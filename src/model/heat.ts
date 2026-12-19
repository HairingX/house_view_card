/**
 * The heating history: for a day, a week, a month or a year, how long each room's floor heating
 * ran, how long the floor temperature limit held it back, and its air, target and floor
 * temperatures.
 *
 * Where the numbers come from is what `heating:` on each climate item names; nothing is looked up.
 * Hours come from a counter in hours (`time:`, `limited_time:`; long-term statistics) where it has
 * data, else from the recorder's history of a state (`state:`, `limited:`): a sensor's value, a
 * binary sensor's `on`, or an attribute; without `state:`, the climate's own `hvac_action`.
 * Temperatures come from the long-term statistics of the air, target and floor sensors.
 *
 * @packageDocumentation
 */

import type { HassEntity, HassMessage } from "../core/hass.ts";
import { isYaml, list, nonEmpty, num, str, yaml, type Yaml } from "../core/values.ts";

/** An hour, in milliseconds. */
export const HOUR = 3600000;
/** A day, in milliseconds. */
export const DAY = 24 * HOUR;

/** The periods the history covers. */
export type Period = "day" | "week" | "month" | "year";
/** What the rooms are measured by. */
export type Metric = "heat" | "limited" | "floor";

/** The periods, with their labels, in the order they are offered. */
export const PERIODS: readonly (readonly [Period, string])[] = [
  ["day", "24 h"],
  ["week", "7 days"],
  ["month", "30 days"],
  ["year", "Year"],
];
/** The measures, with their labels, in the order they are offered. */
export const METRICS: readonly (readonly [Metric, string])[] = [
  ["heat", "Heating"],
  ["limited", "Floor-limited"],
  ["floor", "Floor temp"],
];
/** What each measure is, in a line under the choice. */
export const HINT: Readonly<Record<Metric, string>> = {
  heat: "How many hours each room’s floor heating ran",
  limited: "Hours a room wanted heat, but its floor was already as warm as it may get",
  floor: "Each room’s average floor temperature",
};

/** Whether the value is one of the periods. */
export function isPeriod(v: unknown): v is Period {
  return PERIODS.some(([p]) => p === v);
}

/** Whether the value is one of the measures. */
export function isMetric(v: unknown): v is Metric {
  return METRICS.some(([m]) => m === v);
}

/** The start of the day a time is in, local time. */
export function sod(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** A time some days later, local time. */
export function addDays(t: number, n: number): number {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** A time some months later, local time. */
export function addMonths(t: number, n: number): number {
  const d = new Date(t);
  d.setMonth(d.getMonth() + n);
  return d.getTime();
}

/** Hours, as the panel shows them. */
export function hrs(h: number | null | undefined): string {
  if (h == null) return "–";
  if (h < 0.05) return "0 h";
  return h < 10 ? `${h.toFixed(1)} h` : `${String(Math.round(h))} h`;
}

/** A temperature, as the panel shows it. */
export function deg(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? "–" : `${v.toFixed(1)}°`;
}

/** A share, as the panel shows it. */
export function pct(v: number | null | undefined): string {
  return v == null ? "–" : `${String(Math.round(v * 100))} %`;
}

/** The average of the numbers known, or null when none is. */
export function avg(xs: readonly (number | null | undefined)[]): number | null {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** A state whose time in a value is counted from the recorder's history. */
export interface HeatSource {
  readonly entity: string;
  /** The attribute holding the value; the state when absent. */
  readonly attr?: string | null;
  /** The value that counts. */
  readonly is: unknown;
}

/** Where a climate's numbers come from. */
export interface HeatIds {
  readonly time: string | null;
  readonly limited: string | null;
  readonly air: string | null;
  readonly target: string | null;
  readonly floor: string | null;
  readonly state: HeatSource;
  readonly block: HeatSource | null;
}

/** A room's heating, as the history needs it. */
export interface HeatUnit {
  readonly id: string;
  readonly ids: HeatIds;
}

/**
 * A source of heating or of a limit as the YAML writes it: an entity, or `{ entity, attribute, is }`;
 * `is` is one value or a list, `on` for a binary sensor and `is` here for anything else.
 */
export function heatSource(v: unknown, is: string): HeatSource | null {
  if (v == null) return null;
  if (typeof v === "string") return { entity: v, is: v.startsWith("binary_sensor.") ? "on" : is };
  const o = yaml(v);
  const entity = nonEmpty(o.entity);
  if (!entity) return null;
  return {
    entity,
    attr: nonEmpty(o.attribute),
    is: o.is ?? (entity.startsWith("binary_sensor.") ? "on" : is),
  };
}

/** Whether a value is one a source counts. */
export function counts(src: HeatSource, v: unknown): boolean {
  return list(src.is).map(String).includes(String(v));
}

/** Whether a source holds now, by its entity's state. */
export function holdsNow(src: HeatSource, s: HassEntity | undefined): boolean {
  return !!s && counts(src, src.attr ? s.attributes[src.attr] : s.state);
}

/**
 * Where one climate's numbers come from: `heating:` on its item (a list in the order of
 * `climate:` when it has several), the floor sensor the plan shows for it, else its own
 * `hvac_action`.
 */
export function heatIds(
  item: {
    readonly heating?: unknown;
    readonly climate: readonly string[];
    readonly floor: readonly string[];
  },
  climate: string,
  i: number,
): HeatIds {
  const h = item.heating;
  const picked: unknown = Array.isArray(h) ? list(h)[i] : item.climate.length === 1 ? h : null;
  const sp: Yaml = isYaml(picked) ? picked : {};
  return {
    time: str(sp.time) ?? null,
    limited: str(sp.limited_time) ?? null,
    air: str(sp.air) ?? null,
    target: str(sp.target) ?? null,
    floor: item.floor[i] ?? str(sp.floor) ?? null,
    state: heatSource(sp.state, "heating") ?? {
      entity: climate,
      attr: "hvac_action",
      is: "heating",
    },
    block: heatSource(sp.limited, "floor_temp"),
  };
}

/** A period: its time span and its buckets. */
export interface HeatRange {
  readonly start: number;
  readonly end: number;
  readonly now: number;
  /** The end, or now when the period is not over. */
  readonly stop: number;
  readonly buckets: readonly (readonly [number, number])[];
  /** What a bucket is, as the statistics name it. */
  readonly bucket: "hour" | "day" | "month";
}

/** The period shown, `off` periods before the current one. */
export function heatRange(per: Period, off: number, now: number): HeatRange {
  let start: number, end: number, bucket: HeatRange["bucket"];
  if (per === "day") {
    end = addDays(sod(now), 1 - off);
    start = addDays(end, -1);
    bucket = "hour";
  } else if (per === "week") {
    end = addDays(sod(now), 1 - 7 * off);
    start = addDays(end, -7);
    bucket = "hour";
  } else if (per === "month") {
    end = addDays(sod(now), 1 - 30 * off);
    start = addDays(end, -30);
    bucket = "day";
  } else {
    const m = new Date(now);
    m.setHours(0, 0, 0, 0);
    m.setDate(1);
    end = addMonths(m.getTime(), 1 - 12 * off);
    start = addMonths(end, -12);
    bucket = "month";
  }
  const buckets: [number, number][] = [];
  for (let t = start; t < end;) {
    const n = bucket === "hour" ? t + HOUR : bucket === "day" ? addDays(t, 1) : addMonths(t, 1);
    buckets.push([t, n]);
    t = n;
  }
  return { start, end, now, stop: Math.min(end, now), buckets, bucket };
}

/** The period in words, in the language given. */
export function rangeLabel(per: Period, off: number, r: HeatRange, lang?: string): string {
  const f = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(lang, o);
  if (per === "day")
    return off
      ? f(r.start, { weekday: "short", day: "numeric", month: "short" })
      : `Today, ${f(r.start, { day: "numeric", month: "short" })}`;
  if (per === "year")
    return `${f(r.start, { month: "short", year: "numeric" })} – ${f(r.end - 1, { month: "short", year: "numeric" })}`;
  return `${f(r.start, { day: "numeric", month: "short" })} – ${f(r.end - 1, { day: "numeric", month: "short" })}`;
}

/** What to ask Home Assistant for, for a period. */
export interface HeatQueries {
  /** The long-term statistics, or null when there is nothing to ask for. */
  readonly stats: HassMessage | null;
  /** The history of states. */
  readonly hist: HassMessage | null;
  /** The history of states whose attribute counts, which needs every state with its attributes. */
  readonly histAttrs: HassMessage | null;
  /** From when the history is asked for: older than the recorder keeps, there is nothing. */
  readonly hiFrom: number;
}

/** The messages that fetch a period's numbers. */
export function heatQueries(
  units: readonly HeatUnit[],
  r: HeatRange,
  outdoor: string | null,
): HeatQueries {
  const iso = (t: number) => new Date(t).toISOString();
  const stIds = [
    ...new Set(
      units
        .flatMap((u) => [u.ids.time, u.ids.limited, u.ids.air, u.ids.target, u.ids.floor])
        .concat(outdoor)
        .filter((x): x is string => !!x),
    ),
  ];
  const srcs = units.flatMap((u) => [u.ids.state, u.ids.block]).filter((x): x is HeatSource => !!x);
  const hiIds = [...new Set(srcs.filter((x) => !x.attr).map((x) => x.entity))];
  const hiAttr = [...new Set(srcs.filter((x) => x.attr).map((x) => x.entity))].filter(
    (id) => !hiIds.includes(id),
  );
  const hiFrom = Math.max(r.start, r.now - 11 * DAY);
  const hreq = (ids: string[], attrs: boolean): HassMessage | null =>
    ids.length && hiFrom < r.stop
      ? {
          type: "history/history_during_period",
          start_time: iso(hiFrom),
          end_time: iso(r.stop),
          entity_ids: ids,
          minimal_response: !attrs,
          no_attributes: !attrs,
          significant_changes_only: false,
        }
      : null;
  return {
    stats: stIds.length
      ? {
          type: "recorder/statistics_during_period",
          start_time: iso(r.start),
          end_time: iso(r.end),
          statistic_ids: stIds,
          period: r.bucket,
          types: ["change", "mean", "max"],
        }
      : null,
    hist: hreq(hiIds, false),
    histAttrs: hreq(hiAttr, true),
    hiFrom,
  };
}

/** The time heating ran in a bucket, and the time the bucket is known for, in hours. */
export interface HeatCell {
  readonly v: number;
  readonly len: number;
}

/** A room's numbers over a period. */
export interface HeatRow<U extends HeatUnit = HeatUnit> {
  readonly u: U;
  readonly heat: readonly (HeatCell | null)[];
  readonly lim: readonly (HeatCell | null)[];
  readonly air: readonly (number | null)[];
  readonly tgt: readonly (number | null)[];
  readonly fl: readonly (number | null)[];
  readonly hours: number | null;
  /** The share of the time known that it heated. */
  readonly share: number | null;
  readonly limited: number | null;
  /** The hours known. */
  readonly cover: number;
  /** When its data begins. */
  readonly from: number | null;
  readonly airAvg: number | null;
  readonly tgtAvg: number | null;
  readonly flAvg: number | null;
  readonly flMax: number | null;
}

/** A period's numbers, for every room. */
export interface HeatResult<U extends HeatUnit = HeatUnit> {
  /** When they were fetched. */
  readonly at: number;
  readonly r: HeatRange;
  readonly data: readonly HeatRow<U>[];
  readonly outdoor: { readonly avg: number | null; readonly hdd: number } | null;
}

/**
 * Every room's numbers over a period, from the statistics and the history Home Assistant
 * answered with.
 */
export function heatResult<U extends HeatUnit>(
  units: readonly U[],
  r: HeatRange,
  stats: unknown,
  hist: unknown,
  hiFrom: number,
  outdoor: string | null,
  at: number,
): HeatResult<U> {
  const B = r.buckets;
  const st = yaml(stats);
  const hi = yaml(hist);
  const nulls = (): null[] => B.map(() => null);
  const idx = (t: unknown) => {
    const ms = typeof t === "number" ? (t < 1e12 ? t * 1000 : t) : Date.parse(String(t));
    return B.findIndex(([a, b]) => ms >= a - 60000 && ms < b - 60000);
  };
  const series = (id: string, f: string): (number | null)[] => {
    const out: (number | null)[] = nulls();
    for (const row of list(st[id]).map(yaml)) {
      const i = idx(row.start);
      const v = num(row[f]);
      if (i >= 0 && v != null) out[i] = v;
    }
    return out;
  };
  const time = (x: Yaml): number => {
    const t = num(x.lu) ?? num(x.lc);
    if (t != null) return t * 1000;
    const iso = nonEmpty(x.last_updated) ?? nonEmpty(x.last_changed);
    return iso ? Date.parse(iso) : 0;
  };
  // The time a state held in each bucket, from the recorder's history, and how much of each
  // bucket the history covers, in hours.
  const fromHist = (sc: HeatSource) => {
    const rows = list(hi[sc.entity]).map(yaml);
    if (!rows.length) return null;
    const spans: { a: number; z: number; hit: boolean }[] = [];
    let attrs: unknown = {};
    rows.forEach((x, i) => {
      const a = Math.max(time(x), hiFrom);
      const next = rows[i + 1];
      const z = Math.min(next ? time(next) : r.stop, r.stop);
      if (z <= a) return;
      const s = x.s ?? x.state;
      attrs = x.a ?? x.attributes ?? attrs;
      const v = sc.attr ? yaml(attrs)[sc.attr] : s;
      if (s !== "unavailable" && s !== "unknown") spans.push({ a, z, hit: counts(sc, v) });
    });
    return B.map(([b0, b1]) => {
      let on = 0;
      let cov = 0;
      for (const { a, z, hit } of spans) {
        const o = Math.min(z, b1) - Math.max(a, b0);
        if (o > 0) {
          cov += o;
          if (hit) on += o;
        }
      }
      return { on: on / HOUR, cov: cov / HOUR };
    });
  };
  // A counter where it has a row for the bucket, else the history; null where neither knows.
  const hours = (cnt: string | null, sc: HeatSource | null): (HeatCell | null)[] => {
    const c = cnt ? series(cnt, "change") : nulls();
    const hh = sc ? fromHist(sc) : null;
    return B.map(([b0, b1], k) => {
      const ck = c[k];
      if (ck != null) return { v: Math.max(0, ck), len: (Math.min(b1, r.stop) - b0) / HOUR };
      const h = hh?.[k];
      if (h && h.cov > 0.01) return { v: h.on, len: h.cov };
      return null;
    });
  };
  const data = units.map((u): HeatRow<U> => {
    const heat = hours(u.ids.time, u.ids.state);
    const lim = u.ids.limited || u.ids.block ? hours(u.ids.limited, u.ids.block) : nulls();
    const air = u.ids.air ? series(u.ids.air, "mean") : nulls();
    const tgt = u.ids.target ? series(u.ids.target, "mean") : nulls();
    const fl = u.ids.floor ? series(u.ids.floor, "mean") : nulls();
    const flMax = (u.ids.floor ? series(u.ids.floor, "max") : nulls()).filter(
      (x): x is number => x != null,
    );
    const known = heat.filter((x): x is HeatCell => !!x);
    const hsum = known.length ? known.reduce((a, x) => a + x.v, 0) : null;
    const len = known.reduce((a, x) => a + x.len, 0);
    const lk = lim.filter((x): x is HeatCell => !!x);
    const lsum = lk.length ? lk.reduce((a, x) => a + x.v, 0) : null;
    const first = heat.findIndex(Boolean);
    return {
      u,
      heat,
      lim,
      air,
      tgt,
      fl,
      hours: hsum,
      share: hsum != null && len > 0 ? Math.min(1, hsum / len) : null,
      limited: lsum,
      cover: len,
      from: B[first]?.[0] ?? null,
      airAvg: avg(air),
      tgtAvg: avg(tgt),
      flAvg: avg(fl),
      flMax: flMax.length ? Math.max(...flMax) : null,
    };
  });
  const out = outdoor ? series(outdoor, "mean") : null;
  return {
    at,
    r,
    data,
    outdoor: out
      ? {
          avg: avg(out),
          // Degree days, base 17 °C.
          hdd: B.reduce((a, [b0, b1], k) => {
            const v = out[k];
            return v == null ? a : a + (Math.max(0, 17 - v) * (b1 - b0)) / DAY;
          }, 0),
        }
      : null,
  };
}

/** A room's value in the measure shown. */
export function heatValue(x: HeatRow, metric: Metric): number | null {
  return metric === "heat" ? x.hours : metric === "limited" ? x.limited : x.flAvg;
}

/** Whether any room has a source of floor-limited time. */
export function hasLimited(data: readonly HeatRow[]): boolean {
  return data.some((d) => !!d.u.ids.limited || !!d.u.ids.block);
}

/**
 * Places the rooms' values from 0 to 1: heating and floor-limited hours from none to the most,
 * floor temperature from the coolest to the warmest.
 */
export function heatScale(
  values: readonly (number | null)[],
  metric: Metric,
): (v: number | null) => number | null {
  const vs = values.filter((v): v is number => v != null);
  const hi = vs.length ? Math.max(...vs) : 0;
  const lo = metric === "floor" && vs.length ? Math.min(...vs) : 0;
  return (v) => (v == null ? null : hi - lo > 1e-9 ? (v - lo) / (hi - lo) : vs.length ? 1 : 0);
}

/** A room's value in the measure shown, as the panel words it. */
export function heatFmt(v: number | null, metric: Metric): string {
  return metric === "floor" ? (v == null ? "–" : `${v.toFixed(1)} °C`) : hrs(v);
}
