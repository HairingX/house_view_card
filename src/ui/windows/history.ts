/**
 * A window's history chart: some hours of values as lines, one chart for each unit, the times a
 * state held shaded; a drag across reads it. Asked of Home Assistant's history once, then the new
 * states added as they come.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { attr } from "../../core/hass.ts";
import { isYaml, list, or, yaml, type Yaml } from "../../core/values.ts";
import type { HistoryBlock, HistoryLine } from "../../config/windows.ts";
import {
  buckets,
  periodName,
  periodPhrase,
  periodTitle,
  shadeSpans,
  spanText,
  timeTicks,
  valueRange,
  valueStep,
  type Sample,
} from "../../model/windows.ts";
import { paint } from "../lit.ts";
import { pick, text, type Ctx, type Draw } from "./kit.ts";
import { warn } from "../../core/log.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

interface Point {
  readonly t: number;
  readonly v: unknown;
}

/** A state an entity had, and from when. */
export interface Recorded {
  readonly id: string;
  /** In milliseconds. */
  readonly t: number;
  readonly state: unknown;
  /** Its attributes, where they were asked for. */
  readonly attributes: Yaml;
}

/** Asks Home Assistant for the states of some hours back; nothing without a connection. */
export function recorded(
  c: Ctx,
  ids: readonly string[],
  hours: number,
  attributes: boolean,
): Promise<readonly Recorded[]> | undefined {
  return c
    .h()
    .connection?.sendMessagePromise({
      type: "history/history_during_period",
      start_time: new Date(Date.now() - hours * 3600e3).toISOString(),
      entity_ids: ids,
      minimal_response: !attributes,
      no_attributes: !attributes,
      significant_changes_only: false,
    })
    .then((r) => {
      const res = yaml(r);
      return ids.flatMap((id) =>
        list(res[id])
          .filter(isYaml)
          .map((row) => ({
            id,
            t: Number(row.lu ?? row.lc ?? Date.parse(String(row.last_changed)) / 1000) * 1000,
            state: row.s ?? row.state,
            attributes: yaml(row.a ?? row.attributes),
          })),
      );
    });
}

/**
 * The history block: `entities:` as lines, `hours:` or a choice of `periods:`, and `shade:` (an
 * entity, the states that count, a label, a colour, and `list:` for the times it held).
 */
export function history(c: Ctx, el: HTMLElement, b: HistoryBlock): Draw | null {
  const { st, nf, set } = c;
  const ln = b.entities;
  const sh = b.shade;
  const first = ln[0];
  if (!first) return null;
  // periods: a choice of them over the chart
  const per = b.periods;
  let H = b.hours;
  const shc = sh?.color;
  paint(
    el,
    html`<div class="hist"><div class="hh"><b></b><small></small></div>${per.length > 1 ? html`<div class="hper" role="group">${per.map((h) => html`<button type="button" data-h=${h}>${periodName(h)}</button>`)}</div>` : nothing}<div class="hw"><div class="charts"><div class="none">${t("loading")}</div></div><i class="cur" hidden></i><div class="tip" hidden></div></div><div class="hk"></div>${sh?.list ? html`<div class="hlist"></div>` : nothing}</div>`,
  );
  const unit = (x: HistoryLine): string =>
    text(or(x.unit, or(attr(st(x.entity), "unit_of_measurement"), "")));
  paint(
    pick(el, ".hk"),
    html`${ln.map((x) => html`<span><i style="background:${x.color}"></i>${c.label(x)}</span>`)}${sh ? html`<span><i class="sq" style="background:${shc}"></i>${sh.label}</span>` : nothing}`,
  );
  const data = new Map<string, Point[]>();
  let loaded = false;
  let geo: { G: number; t0: number; t1: number }[] = [];
  let gen = 0;
  let key = "";
  const add = (id: string, t: number, v: unknown): void => {
    const a = data.get(id) ?? [];
    const last = a[a.length - 1];
    if (!last || t > last.t) {
      a.push({ t, v });
      data.set(id, a);
    }
  };
  const ids = [
    ...new Set(
      [...ln.map((x) => x.entity), sh?.entity].filter(
        (e): e is string => typeof e === "string" && e !== "",
      ),
    ),
  ];
  const hpers = [...el.querySelectorAll<HTMLButtonElement>(".hper button")];
  const load = (): void => {
    const g = ++gen;
    data.clear();
    loaded = false;
    key = "";
    set(el.querySelector(".hh b"), or(b.title, periodTitle(H)));
    for (const x of hpers) x.setAttribute("aria-pressed", String(Number(x.dataset.h) === H));
    void recorded(c, ids, H, false)
      ?.then((rows) => {
        if (g !== gen) return;
        for (const r of rows) add(r.id, r.t, r.state);
        loaded = true;
        c.redraw();
      })
      .catch((e: unknown) => {
        if (g !== gen) return;
        warn("history: the history could not be read", e);
        loaded = true;
        c.redraw();
      });
  };
  for (const x of hpers)
    x.addEventListener("click", () => {
      if (Number(x.dataset.h) === H) return;
      H = Number(x.dataset.h);
      load();
    });
  load();
  const charts = pick(el, ".charts");
  const tip = pick(el, ".tip");
  const cur = pick(el, ".cur");
  const hm = (t: number): string =>
    new Date(t).toLocaleTimeString(c.L(), {
      hour: "2-digit",
      minute: "2-digit",
      hour12: c.hour12(),
    });
  const hide = (): void => {
    cur.hidden = tip.hidden = true;
  };
  // the last value a line had by a moment, or none
  const valueAt = (id: unknown, t: number): number =>
    parseFloat(String((data.get(text(id)) ?? []).filter((p) => p.t <= t).at(-1)?.v));
  // drag (or hover): the moment under the finger, and every line's value then
  const at = (e: PointerEvent): void => {
    const g = geo[0];
    if (!g) return;
    const r = charts.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - r.left, g.G), r.width);
    const t = g.t0 + ((x - g.G) / (r.width - g.G)) * (g.t1 - g.t0);
    // over days: the date too
    paint(
      tip,
      html`<small>${H > 24 ? new Date(t).toLocaleString(c.L(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: c.hour12() }) : `${new Date(t).toLocaleDateString(c.L(), { weekday: "short" })} ${hm(t)}`}</small>${ln.map(
        (x) => {
          const v = valueAt(x.entity, t);
          return finite(v)
            ? html`<div><b style="color:${x.color}">${nf(v, 1)}</b> ${unit(x)} · ${c.label(x)}</div>`
            : nothing;
        },
      )}`,
    );
    cur.hidden = tip.hidden = false;
    cur.style.left = `${String(x)}px`;
    const w = tip.offsetWidth;
    tip.style.left = `${String(Math.min(Math.max(x - w / 2, 0), r.width - w))}px`;
  };
  const hw = pick(el, ".hw");
  let hideT: ReturnType<typeof setTimeout> | undefined;
  hw.addEventListener("pointerdown", (e) => {
    clearTimeout(hideT);
    at(e);
  });
  hw.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" || e.buttons) at(e);
  });
  hw.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse") hide();
    else hideT = setTimeout(hide, 1800);
  });
  hw.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") hide();
  });
  return () => {
    if (!loaded) return;
    const now = Date.now();
    const t0 = now - H * 3600e3;
    const t1 = now;
    for (const id of ids) {
      const s = st(id);
      if (s) add(id, Math.max(Date.parse(s.last_changed), t0), s.state);
    }
    // a value with no unit goes with the first chart
    const groups = new Map<string, HistoryLine[]>();
    const u0 = unit(first);
    ln.forEach((x) => {
      const u = unit(x) || u0;
      const g = groups.get(u) ?? [];
      groups.set(u, g);
      g.push(x);
    });
    const W = Math.max(260, Math.round(charts.getBoundingClientRect().width) || 520);
    const pts0 = (id: unknown): Point[] => data.get(text(id)) ?? [];
    const k = [
      ...ids.map((id) => `${String(pts0(id).length)}:${String(pts0(id).slice(-1)[0]?.v)}`),
      Math.floor(now / 300e3),
      W,
    ].join("|");
    if (k === key) return;
    key = k;
    // the shading: when the state held (heating), from the history of its entity
    const shades = sh ? shadeSpans(pts0(sh.entity), (v) => sh.is.includes(String(v)), t0, t1) : [];
    const out: TemplateResult[] = [];
    geo = [];
    // a unit with no number in its history has no chart: the first and the last are of those drawn
    const drawn = [...groups.entries()]
      .map(([u, rows]) => {
        const pts = rows.map((x) => ({
          x,
          a: pts0(x.entity)
            .map((p): Sample => ({ t: Math.max(p.t, t0), v: parseFloat(String(p.v)) }))
            .filter((p) => finite(p.v)),
        }));
        return { u, pts, vs: pts.flatMap((p) => p.a.map((q) => q.v)) };
      })
      .filter((d) => d.vs.length)
      .map((d) => {
        const [mn, mx] = valueRange(d.vs);
        // whole numbers: a chart is at least 2 wide, so a step is never below 1
        const stp = valueStep(mn, mx);
        const lines: { v: number; label: string }[] = [];
        for (let v = Math.ceil(mn / stp) * stp; v <= mx; v += stp)
          lines.push({ v, label: `${nf(Math.abs(v) < stp / 1e6 ? 0 : v, 0)} ${d.u}`.trim() });
        return { ...d, mn, mx, lines };
      });
    // room for the longest label, the same in every chart as one line is dragged across them all
    const longest = Math.max(0, ...drawn.flatMap((d) => d.lines.map((l) => l.label.length)));
    const G = Math.max(30, Math.ceil(longest * 5.8) + 8);
    const { step: stp0, ticks } = timeTicks(t0, t1, W - G);
    // days apart: their dates
    const tl = (t: number): string =>
      stp0 > 864e5
        ? new Date(t).toLocaleDateString(c.L(), { day: "numeric", month: "short" })
        : stp0 === 864e5
          ? new Date(t).toLocaleDateString(c.L(), { weekday: "short" })
          : hm(t);
    drawn.forEach(({ u, pts, mn, mx, lines }, gi) => {
      const last = gi === drawn.length - 1;
      const H0 = (gi === 0 ? 92 : 52) + (last ? 16 : 0);
      const top = 6;
      const bot = last ? 18 : 4;
      const X = (t: number): number => G + ((t - t0) / (t1 - t0)) * (W - G);
      const Y = (v: number): number => top + (1 - (v - mn) / (mx - mn)) * (H0 - top - bot);
      const g: TemplateResult[] = shades.map(
        ([a, z]) =>
          svg`<rect class="sh" style="fill:${shc}" x=${X(a).toFixed(1)} y=${top} width=${Math.max(1, X(z) - X(a)).toFixed(1)} height=${H0 - top - bot}/>`,
      );
      for (const { v, label } of lines)
        g.push(
          svg`<path class="yg" d="M${G},${Y(v).toFixed(1)}H${W}"/><text class="yl" x=${G - 5} y=${(Y(v) + 3.5).toFixed(1)}>${label}</text>`,
        );
      if (last)
        for (const h of ticks)
          if (X(h) < W - 28 && X(h) > G + 10)
            g.push(
              svg`<text class="xl" x=${X(h).toFixed(1)} y=${H0 - 3} text-anchor="middle">${tl(h)}</text>`,
            );
      pts.forEach(({ x, a: a0 }) => {
        let a = a0;
        if (!a.length) return;
        const step = x.step;
        // more points than the chart has room for (a week of a fridge's power): the mean every
        // 2 px as the line, its range as a band
        const slot = (2 * (t1 - t0)) / (W - G);
        if (!step && a.length > (W - G) / 2) {
          const bk = buckets(a, t0, t1, slot);
          const ks = [...bk.entries()].sort((p, q) => p[0] - q[0]);
          const mid = (q: number): string => X(t0 + (q + 0.5) * slot).toFixed(1);
          a = ks.map(([q, e]) => ({ t: t0 + (q + 0.5) * slot, v: e.s / e.w }));
          const d =
            ks.map(([q, e], n) => `${n ? "L" : "M"}${mid(q)},${Y(e.hi).toFixed(1)}`).join("") +
            ks
              .slice()
              .reverse()
              .map(([q, e]) => `L${mid(q)},${Y(e.lo).toFixed(1)}`)
              .join("") +
            "Z";
          g.push(svg`<path class="band" style="fill:${x.color}" d=${d}/>`);
        }
        const d =
          a
            .map((p, n) =>
              n
                ? step
                  ? `H${X(p.t).toFixed(1)}V${Y(p.v).toFixed(1)}`
                  : `L${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`
                : `M${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`,
            )
            .join("") + `H${X(t1).toFixed(1)}`;
        g.push(svg`<path class="ln${x.dash ? " dash" : ""}" style="stroke:${x.color}" d=${d}/>`);
      });
      out.push(html`<svg viewBox="0 0 ${W} ${H0}" data-u=${u}>${g}</svg>`);
      geo.push({ G, t0, t1 });
    });
    paint(charts, out.length ? out : html`<div class="none">${t("noHistoryYet")}</div>`);
    const span = (id: unknown): [number, number] | null => {
      const a = pts0(id)
        .map((p) => parseFloat(String(p.v)))
        .filter(finite);
      return a.length ? [Math.min(...a), Math.max(...a)] : null;
    };
    const r0 = span(first.entity);
    set(
      el.querySelector(".hh small"),
      r0 ? `${nf(r0[0], 1)} – ${nf(r0[1], 1)} ${unit(first)}` : "",
    );
    // when the shaded state held, newest first: the times a plug was off, say
    const hl = el.querySelector<HTMLElement>(".hlist");
    if (hl) {
      const when = (t: number): string =>
        new Date(t).toLocaleString(c.L(), {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: c.hour12(),
        });
      const rows = shades.slice().reverse();
      const L = text(sh?.label);
      const period = periodPhrase(H);
      hl.classList.toggle("none", !rows.length);
      paint(
        hl,
        rows.length
          ? html`<b>${t("shadeTimes", { label: L, n: rows.length, period })}</b>${rows.slice(0, 8).map(([a, z]) => html`<div><span>${when(a)}${z >= t1 ? ` – ${t("now")}` : ""}</span><span>${spanText(z - a, nf)}</span></div>`)}${rows.length > 8 ? html`<div class="more">${t("andMore", { n: rows.length - 8 })}</div>` : nothing}`
          : html`<b>${t("notInPeriod", { label: L.toLowerCase(), period })}</b>`,
      );
    }
  };
}
