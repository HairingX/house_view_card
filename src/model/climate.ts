/**
 * What a room's temperature tile and an entity's label read.
 *
 * @packageDocumentation
 */

import { attrNum, attrStr, type Hass, type HassEntity } from "../core/hass.ts";
import { num, toNum } from "../core/values.ts";
import type { ClimateItem, EntityItem } from "../config/card.ts";

/** The mean of the numbers that are finite; NaN when there is none. */
export function mean(xs: readonly number[]): number {
  const ok = xs.filter(Number.isFinite);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : NaN;
}

/** A number with its decimals and unit, or a dash when there is none. */
export function fixed(x: number, decimals: number, unit: string): string {
  return Number.isFinite(x) ? x.toFixed(decimals) + unit : "–";
}

/** What a room's temperature tile shows. */
export interface ClimateReading {
  /** The temperature, as shown. */
  readonly temperature: string;
  /** The thermostats' target, as shown. */
  readonly target: string;
  readonly humidity: string;
  readonly floor: string;
  readonly co2: string;
  /** The CO₂ is high, and very high. */
  readonly co2High: boolean;
  readonly co2VeryHigh: boolean;
  /** A thermostat is heating. */
  readonly heating: boolean;
  /** No temperature reads. */
  readonly unavailable: boolean;
}

/** What a room's temperature tile shows: the means of its thermostats and sensors. */
export function climateReading(hass: Hass, it: ClimateItem): ClimateReading {
  const n = (id: string): number => toNum(hass.states[id]?.state);
  const st = it.climate
    .map((e) => hass.states[e])
    .filter((x): x is HassEntity => x !== undefined && x.state !== "unavailable");
  const temps = st.map((x) => attrNum(x, "current_temperature")).concat(it.temperature.map(n));
  const t = mean(temps);
  const co2 = mean(it.co2.map(n));
  return {
    temperature: fixed(t, 1, "°"),
    target: fixed(mean(st.map((x) => attrNum(x, "temperature"))), 1, "°"),
    humidity: fixed(mean(it.humidity.map(n)), 0, "%"),
    floor: fixed(mean(it.floor.map(n)), 1, "°"),
    co2: fixed(co2, 0, " ppm"),
    co2High: co2 >= (num(it.co2_high) ?? 1000),
    co2VeryHigh: co2 >= (num(it.co2_very_high) ?? 1400),
    heating: st.some((x) => x.attributes.hvac_action === "heating"),
    unavailable: !Number.isFinite(t),
  };
}

/** The states in which an entity's marker shows as on. */
const ON = ["on", "open", "playing", "unlocked", "home", "heat", "cool"];

/** Whether an entity's marker shows as on. */
export function entityOn(s: HassEntity | undefined): boolean {
  return ON.includes(s?.state ?? "");
}

/**
 * What an entity's label reads: a number with its unit, rounded as the YAML says (one decimal
 * below ten, none above), else the state as Home Assistant words it.
 */
export function entityLabel(hass: Hass, it: EntityItem, s: HassEntity): string {
  const u = attrStr(s, "unit_of_measurement");
  const v = toNum(s.state);
  if (Number.isFinite(v) && u) {
    const d = num(it.decimals) ?? (Math.abs(v) < 10 ? 1 : 0);
    return `${v.toFixed(d)}${u === "%" ? "%" : " " + u}`;
  }
  return hass.formatEntityState ? hass.formatEntityState(s) : s.state;
}
