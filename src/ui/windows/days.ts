/**
 * Blocks that look back over the days: when each of some things was on, and how much was used
 * each day.
 *
 * @packageDocumentation
 */

import { html, nothing, render } from "lit";
import { isYaml, list, num, or, yaml } from "../../core/values.ts";
import type { Block, DailyBlock, TimelineBlock } from "../../config/windows.ts";
import { counts } from "../../model/heat.ts";
import { convert } from "../../model/units.ts";
import {
  dayStart,
  dayTicks,
  periodPhrase,
  periodTitle,
  shadeSpans,
  stepDecimals,
  valueStep,
} from "../../model/windows.ts";
import { recorded } from "./history.ts";
import type { Ctx, Draw } from "./kit.ts";
import { onWidth, wordFitter } from "./words.ts";
import { warn } from "../../core/log.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

/** The height of the tallest bar, and where the bars stand, in pixels from the bottom. */
const TALL = 92;
const FOOT = 17;

/** How long after an hour its statistics are surely made, in milliseconds. */
const MADE = 120e3;

/** The title a block that draws its own has when the YAML gives none. */
export function defaultTitle(b: Block): string | undefined {
  if (b.type === "daily") return t("perDay");
  if (b.type !== "timeline") return undefined;
  const heating = b.items.every((x) => list(x.is).every((v) => v === "heating"));
  return heating ? t("timelineTitle", { period: periodPhrase(b.hours) }) : periodTitle(b.hours);
}

/** Whether a state says anything of what its entity does. */
const says = (state: unknown): boolean =>
  state != null && !["unavailable", "unknown", ""].some((s) => s === state);

/**
 * The timeline block: a row for each thing that was on in the last hours, when it was and the
 * hours in all, most first. One whose history says nothing has a dash.
 */
export function timeline(c: Ctx, el: HTMLElement, b: TimelineBlock): Draw | null {
  if (!b.items.length) return null;
  const host = document.createElement("div");
  host.className = "dy";
  host.style.setProperty("--c", b.color);
  el.append(host);
  const fit = wordFitter(c, host, ".dyr > span:first-child", "", false);
  onWidth(host, fit);
  const ids = [...new Set(b.items.map((x) => x.entity))];
  const items = b.items.map((x) => ({
    x,
    a: [] as { t: number; v: unknown }[],
    known: false,
  }));
  let loaded = false;
  let failed = false;
  void recorded(
    c,
    ids,
    b.hours,
    b.items.some((x) => !!x.attr),
  )
    ?.then((rows) => {
      for (const r of rows)
        for (const i of items)
          if (i.x.entity === r.id) {
            i.a.push({ t: r.t, v: i.x.attr ? r.attributes[i.x.attr] : r.state });
            i.known ||= says(r.state);
          }
    })
    .catch((e: unknown) => {
      failed = true;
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
      .map(({ x, a, known }) => {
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
        return { x, known, spans, hours: spans.reduce((n, [p, q]) => n + q - p, 0) / 3600e3 };
      })
      .filter((r) => r.hours > 0 || !r.known)
      .sort((p, q) => q.hours - p.hours);
    const none = !loaded
      ? t("loading")
      : failed
        ? t("historyFailed")
        : items.every((i) => !i.known)
          ? t("noHistoryYet")
          : rows.length
            ? ""
            : t("noneInPeriod", { period: periodPhrase(b.hours) });
    const tick = (x: number): string =>
      b.hours > 48
        ? new Date(x).toLocaleDateString(c.L(), { day: "numeric", month: "short" })
        : String(new Date(x).getHours()).padStart(2, "0");
    render(
      html`${b.title === "" ? nothing : html`<div class="dyh"><span>${b.title ?? defaultTitle(b)}</span><small>${t("hoursHead")}</small></div>`}${
        none
          ? html`<div class="none">${none}</div>`
          : html`${rows.map((r) => html`<div class="dyr"><span>${c.label(r.x)}</span><i>${r.spans.map(([p, q]) => html`<s style="left:${at(p)};width:${String(((q - p) / (t1 - t0)) * 100)}%"></s>`)}</i><span>${r.known ? t("hours", { h: c.nf(r.hours, 1) }) : "–"}</span></div>`)}
                <div class="dyr ax"><span></span><i>${dayTicks(t0, t1).map((x) => html`<s style="left:${at(x)}">${tick(x)}</s>`)}</i><span></span></div>`
      }`,
      host,
    );
    fit();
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
  let failed = false;
  let asked = NaN;
  let days: readonly number[] = [];
  let chosen: number | null = null;
  // the days are Home Assistant's, as its statistics are
  const zone = (): string | undefined => c.h().config?.time_zone;
  const load = (now: number): void => {
    void c
      .h()
      .callWS?.({
        type: "recorder/statistics_during_period",
        start_time: new Date(dayStart(now, zone(), 1 - b.days)).toISOString(),
        statistic_ids: [id],
        period: "day",
        types: ["change"],
      })
      .then((r) => {
        failed = false;
        for (const row of list(yaml(r)[id]).filter(isYaml)) {
          const v = num(row.change);
          const at = typeof row.start === "string" ? Date.parse(row.start) : Number(row.start);
          if (v !== undefined) used.set(dayStart(at, zone()), v);
        }
      })
      .catch((e: unknown) => {
        failed = true;
        warn("daily: the statistics could not be read", e);
      })
      .then(() => {
        loaded = true;
        c.redraw();
      });
  };
  return () => {
    const now = Date.now();
    // the statistics of an hour are made just after it has passed
    const hour = Math.floor((now - MADE) / 3600e3);
    if (hour !== asked) {
      asked = hour;
      load(now);
    }
    const today = dayStart(now, zone());
    if (days.at(-1) !== today)
      days = Array.from({ length: b.days }, (_, i) => dayStart(now, zone(), i + 1 - b.days));
    const own = c.st(id)?.attributes.unit_of_measurement;
    const live = convert(c.num(b.today), c.st(b.today)?.attributes.unit_of_measurement, own);
    const of = (d: number): number => (d === today && finite(live) ? live : (used.get(d) ?? NaN));
    const values = days.map(of);
    const any = values.some(finite);
    const most = Math.max(0, ...values.filter(finite));
    // nothing used at all is a chart too, its only line 0
    const max = most || 1;
    const unit = String(or(own, ""));
    const say = (v: number): string => (finite(v) ? `${c.nf(v, b.precision)} ${unit}`.trim() : "–");
    const step = valueStep(0, max);
    const lines = Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step);
    const places = most ? stepDecimals(step) : 0;
    const y = (v: number): string => `bottom:${String((v / max) * TALL + FOOT)}px`;
    const picked = chosen !== null && days.includes(chosen) ? chosen : today;
    const date = (d: number): string =>
      d === today
        ? t("todayTitle")
        : new Date(d).toLocaleDateString(c.L(), {
            day: "numeric",
            month: "short",
            timeZone: zone(),
          });
    const every = Math.ceil(b.days / 14);
    render(
      html`<div class="dyh">${b.title === "" ? nothing : html`<span>${b.title ?? defaultTitle(b)}</span>`}<small>${date(picked)}: <b>${say(of(picked))}</b></small></div>${
        !any
          ? html`<div class="none">${t(!loaded ? "loading" : failed ? "historyFailed" : "noHistoryYet")}</div>`
          : html`<div class="dyb"><div class="dyy">${lines.map((v) => html`<span style=${y(v)}>${`${c.nf(v, places)} ${unit}`.trim()}</span>`)}</div><div class="dyp">${lines.map((v) => html`<hr style=${y(v)}>`)}<div>${days.map(
              (d, i) =>
                html`<button type="button" aria-pressed=${String(d === picked)} aria-label="${date(d)}: ${say(of(d))}" @click=${() => {
                  chosen = d;
                  c.redraw();
                }}><i style="height:${String(finite(of(d)) ? Math.max(0, (of(d) / max) * TALL) : 0)}px"></i><span>${(b.days - 1 - i) % every ? "" : Number(new Date(d).toLocaleDateString("en-US", { day: "numeric", timeZone: zone() }))}</span></button>`,
            )}</div></div></div>`
      }`,
      host,
    );
  };
}
