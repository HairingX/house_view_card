/**
 * Blocks that look back over the days: when each of some things was on, and how much was used
 * each day.
 *
 * @packageDocumentation
 */

import { html, nothing, render } from "lit";
import { isYaml, list, num, or, yaml } from "../../core/values.ts";
import type { DailyBlock, TimelineBlock } from "../../config/windows.ts";
import { addDays, counts, sod } from "../../model/heat.ts";
import { dayTicks, periodPhrase, shadeSpans, valueStep } from "../../model/windows.ts";
import { recorded } from "./history.ts";
import type { Ctx, Draw } from "./kit.ts";
import { warn } from "../../core/log.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

/** The height of the tallest bar, and where the bars stand, in pixels from the bottom. */
const TALL = 92;
const FOOT = 17;

/**
 * The timeline block: a row for each thing that was on in the last hours, when it was and the
 * hours in all, most first.
 */
export function timeline(c: Ctx, el: HTMLElement, b: TimelineBlock): Draw | null {
  if (!b.items.length) return null;
  const host = document.createElement("div");
  host.className = "dy";
  host.style.setProperty("--c", b.color);
  el.append(host);
  const ids = [...new Set(b.items.map((x) => x.entity))];
  const items = b.items.map((x) => ({ x, a: [] as { t: number; v: unknown }[] }));
  let loaded = false;
  void recorded(
    c,
    ids,
    b.hours,
    b.items.some((x) => !!x.attr),
  )
    ?.then((rows) => {
      for (const r of rows)
        for (const { x, a } of items)
          if (x.entity === r.id) a.push({ t: r.t, v: x.attr ? r.attributes[x.attr] : r.state });
    })
    .catch((e: unknown) => {
      warn("timeline: the history could not be read", e);
    })
    .then(() => {
      loaded = true;
      c.redraw();
    });
  return () => {
    const t1 = Date.now();
    const t0 = t1 - b.hours * 3600e3;
    const at = (x: number): string => `${String(((x - t0) / (t1 - t0)) * 100)}%`;
    const rows = items
      .map(({ x, a }) => {
        const s = c.st(x.entity);
        const last = a.at(-1);
        if (last && s) {
          // an attribute changes without the state's last change
          const [v, since] = x.attr
            ? [s.attributes[x.attr], s.last_updated]
            : [s.state, s.last_changed];
          if (v !== last.v && Date.parse(since) > last.t) a.push({ t: Date.parse(since), v });
        }
        const spans = shadeSpans(a, (q) => counts(x, q), t0, t1);
        return { x, spans, hours: spans.reduce((n, [p, q]) => n + q - p, 0) / 3600e3 };
      })
      .filter((r) => r.hours > 0)
      .sort((p, q) => q.hours - p.hours);
    const period = periodPhrase(b.hours);
    const tick = (x: number): string =>
      b.hours > 48
        ? new Date(x).toLocaleDateString(c.L(), { day: "numeric", month: "short" })
        : String(new Date(x).getHours()).padStart(2, "0");
    render(
      html`${b.title === "" ? nothing : html`<div class="dyh"><span>${b.title ?? t("timelineTitle", { period })}</span><small>${t("hoursHead")}</small></div>`}${
        !loaded
          ? html`<div class="none">${t("loading")}</div>`
          : !rows.length
            ? html`<div class="none">${t("noneInPeriod", { period })}</div>`
            : html`${rows.map((r) => html`<div class="dyr"><span>${c.label(r.x)}</span><i>${r.spans.map(([p, q]) => html`<s style="left:${at(p)};width:${String(((q - p) / (t1 - t0)) * 100)}%"></s>`)}</i><span>${t("hours", { h: c.nf(r.hours, 1) })}</span></div>`)}
                <div class="dyr ax"><span></span><i>${dayTicks(t0, t1).map((x) => html`<s style="left:${at(x)}">${tick(x)}</s>`)}</i><span></span></div>`
      }`,
      host,
    );
  };
}

/**
 * The daily block: how much a meter counted each day, from its long-term statistics, as bars
 * against an axis with its unit, and the exact number of the day chosen.
 */
export function daily(c: Ctx, el: HTMLElement, b: DailyBlock): Draw | null {
  const id = b.entity;
  if (!id) return null;
  const host = document.createElement("div");
  host.className = "dy";
  host.style.setProperty("--c", b.color);
  el.append(host);
  const used = new Map<number, number>();
  let loaded = false;
  let asked = 0;
  let chosen: number | null = null;
  // the statistics of an hour are made after it has passed
  const HOURLY = 3600e3;
  const load = (now: number): void => {
    asked = now;
    void c
      .h()
      .callWS?.({
        type: "recorder/statistics_during_period",
        start_time: new Date(addDays(sod(now), 1 - b.days)).toISOString(),
        statistic_ids: [id],
        period: "day",
        types: ["change"],
      })
      .then((r) => {
        for (const row of list(yaml(r)[id]).filter(isYaml)) {
          const v = num(row.change);
          const at = typeof row.start === "string" ? Date.parse(row.start) : Number(row.start);
          if (v !== undefined) used.set(sod(at), v);
        }
      })
      .catch((e: unknown) => {
        warn("daily: the statistics could not be read", e);
      })
      .then(() => {
        loaded = true;
        c.redraw();
      });
  };
  return () => {
    const now = Date.now();
    if (now - asked >= HOURLY) load(now);
    const today = sod(now);
    const days = Array.from({ length: b.days }, (_, i) => addDays(today, i + 1 - b.days));
    const live = c.num(b.today);
    const of = (d: number): number => (d === today && finite(live) ? live : (used.get(d) ?? NaN));
    const values = days.map(of);
    const max = Math.max(0, ...values.filter(finite));
    const unit = String(or(c.st(id)?.attributes.unit_of_measurement, ""));
    const say = (v: number): string => (finite(v) ? `${c.nf(v, b.precision)} ${unit}`.trim() : "–");
    const step = valueStep(0, max);
    const lines = max ? Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step) : [];
    const places = step < 1 ? Math.ceil(-Math.log10(step)) : 0;
    const y = (v: number): string => `bottom:${String((v / max) * TALL + FOOT)}px`;
    const picked = chosen !== null && days.includes(chosen) ? chosen : today;
    const date = (d: number): string =>
      d === today
        ? t("todayTitle")
        : new Date(d).toLocaleDateString(c.L(), { day: "numeric", month: "short" });
    const every = Math.ceil(b.days / 14);
    render(
      html`<div class="dyh">${b.title === "" ? nothing : html`<span>${b.title ?? t("perDay")}</span>`}<small>${date(picked)}: <b>${say(of(picked))}</b></small></div>${
        !max
          ? html`<div class="none">${t(loaded ? "noHistoryYet" : "loading")}</div>`
          : html`<div class="dyb"><div class="dyy">${lines.map((v) => html`<span style=${y(v)}>${`${c.nf(v, places)} ${unit}`.trim()}</span>`)}</div><div class="dyp">${lines.map((v) => html`<hr style=${y(v)}>`)}<div>${days.map(
              (d, i) =>
                html`<button type="button" aria-pressed=${String(d === picked)} aria-label="${date(d)}: ${say(of(d))}" @click=${() => {
                  chosen = d;
                  c.redraw();
                }}><i style="height:${String(finite(of(d)) ? Math.max(0, (of(d) / max) * TALL) : 0)}px"></i><span>${(b.days - 1 - i) % every ? "" : new Date(d).getDate()}</span></button>`,
            )}</div></div></div>`
      }`,
      host,
    );
  };
}
