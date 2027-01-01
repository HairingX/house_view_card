/**
 * Electricity prices: the hours a price sensor publishes and forecasts, the cheapest hours in a
 * row for what the car needs, and prices as people say them.
 *
 * @packageDocumentation
 */

import { stepDecimals } from "./windows.ts";
import type { HassEntity } from "../core/hass.ts";
import { list, yaml } from "../core/values.ts";
import { scalar, shown } from "./ev.ts";
import type { Plan } from "./ev.ts";

/** An hour's electricity price. */
export interface PricePoint {
  /** The hour's start, ms since the epoch. */
  readonly t: number;
  readonly p: number;
  /** Forecast, not published. */
  readonly fc: boolean;
}

/** The cheapest hours in a row. */
export interface PriceWindow {
  /** The first hour, ms since the epoch. */
  readonly t: number;
  /** The mean price. */
  readonly m: number;
  /** Partly forecast. */
  readonly fc: boolean;
}

/** The cheapest hours for what the car needs, and what they were worked out from. */
export interface Cheapest {
  readonly plan: Plan | null;
  /** The hours needed; 0 when not known. */
  readonly L: number;
  /** The deadline, ms since the epoch, or Infinity. */
  readonly dl: number;
  readonly best: PriceWindow | null;
}

const HOUR = 3600e3;

function points(entries: unknown, fc: boolean): PricePoint[] {
  return list(entries)
    .map((raw) => {
      const e = yaml(raw);
      return {
        t: Date.parse(scalar(e.hour) || scalar(e.start) || scalar(e.time)),
        p: parseFloat(String(e.price ?? e.value)),
        fc,
      };
    })
    .filter((e) => Number.isFinite(e.t) && Number.isFinite(e.p));
}

/**
 * The price hour by hour: today and tomorrow as published (`raw_today`, `raw_tomorrow`), then
 * the forecast (`forecast`) after them; shorter prices are averaged per hour.
 */
export function priceSeries(s: HassEntity | undefined): PricePoint[] {
  const a = s?.attributes ?? {};
  const pts = (entries: unknown, fc: boolean): PricePoint[] =>
    Array.isArray(entries) ? points(entries, fc) : [];
  const real = [...pts(a.raw_today, false), ...pts(a.raw_tomorrow, false)];
  const last = real.length ? Math.max(...real.map((e) => e.t)) : -Infinity;
  const all = [...real, ...pts(a.forecast, true).filter((e) => e.t > last)];
  const hours = new Map<number, { t: number; s: number; n: number; fc: boolean }>();
  for (const e of all) {
    const h = Math.floor(e.t / HOUR) * HOUR;
    const x = hours.get(h) ?? { t: h, s: 0, n: 0, fc: e.fc };
    x.s += e.p;
    x.n++;
    hours.set(h, x);
  }
  return [...hours.values()]
    .sort((x, y) => x.t - y.t)
    .map((x) => ({ t: x.t, p: x.s / x.n, fc: x.fc }));
}

const SIGNS: Readonly<Record<string, string>> = {
  DKK: "kr",
  SEK: "kr",
  NOK: "kr",
  EUR: "€",
  USD: "$",
  GBP: "£",
};

/**
 * The unit a price is said in: the one the YAML names, else the sensor's unit before "/kWh",
 * a currency code as its sign.
 */
export function priceUnit(named: unknown, sensorUnit: unknown): string {
  if (named) return scalar(named);
  const a = shown(sensorUnit).replace(/\/.*$/s, "").trim();
  return SIGNS[a.toUpperCase()] ?? a;
}

/** A price as people say it: "1,40 kr", "85 øre"; two decimals below 10. */
export function priceText(v: number, unit: string, lang: Intl.LocalesArgument): string {
  if (!Number.isFinite(v)) return "";
  const d = Math.abs(v) < 10 ? 2 : 0;
  return `${v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d })} ${unit}`.trim();
}

/** The whole hours charging takes, at least one; 0 when what the car needs is not known. */
export function hoursNeeded(plan: Plan | null): number {
  const h = plan?.hours ?? NaN;
  return Number.isFinite(h) && h > 0.05 ? Math.max(1, Math.ceil(h)) : 0;
}

function cheapestIn(points: readonly PricePoint[], L: number): PriceWindow | null {
  let best: PriceWindow | null = null;
  for (const [i, first] of points.entries()) {
    const last = points[i + L - 1];
    if (!last) break;
    if (last.t - first.t !== (L - 1) * HOUR) continue;
    const w = points.slice(i, i + L);
    const m = w.reduce((s, e) => s + e.p, 0) / L;
    if (!best || m < best.m) best = { t: first.t, m, fc: w.some((e) => e.fc) };
  }
  return best;
}

/**
 * The cheapest `L` hours in a row that end by the deadline, from now on: published prices
 * first, the forecast only when they hold no such hours (and it is on).
 */
export function cheapest(
  all: readonly PricePoint[],
  L: number,
  dl: number,
  now: number,
  fcOn: boolean,
): PriceWindow | null {
  if (!L) return null;
  const fut = all.filter((e) => e.t + HOUR > now && e.t + HOUR <= dl);
  return (
    cheapestIn(
      fut.filter((e) => !e.fc),
      L,
    ) ?? (fcOn ? cheapestIn(fut, L) : null)
  );
}

/** The levels of a price scale: a round step that gives about four, its decimals, and the levels. */
export function priceTicks(
  pmin: number,
  pmax: number,
): { readonly dec: number; readonly ticks: number[] } {
  const raw = (pmax - pmin) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  let stp = 10 * mag;
  for (const m of [1, 2, 2.5, 5])
    if (m * mag >= raw) {
      stp = m * mag;
      break;
    }
  const dec = stepDecimals(stp);
  const ticks: number[] = [];
  for (let v = Math.ceil(pmin / stp) * stp; v <= pmax + 1e-9; v += stp) ticks.push(v);
  return { dec, ticks };
}
