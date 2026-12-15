/**
 * How light it is outside: what the house's day picture is laid over its night picture by.
 *
 * @packageDocumentation
 */

import type { Hass } from "../core/hass.ts";
import { toNum } from "../core/values.ts";
import type { Background } from "../config/card.ts";

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * How much of the day picture shows, from 0 (night) to 1 (day): by a light sensor when it reads,
 * else by the sun's elevation around dusk, else by an entity that is on at night.
 */
export function dayFactor(hass: Hass, bg: Background): number {
  const lux = bg.lux_entity ? toNum(hass.states[bg.lux_entity]?.state) : NaN;
  if (Number.isFinite(lux)) {
    const lo = Math.max(0.1, bg.lux_threshold);
    const hi = Math.max(lo * 1.5, bg.lux_day);
    return clamp(Math.log(Math.max(lux, 0.01) / lo) / Math.log(hi / lo));
  }
  if (bg.night === "sun") {
    const sun = hass.states["sun.sun"];
    const el = toNum(sun?.attributes.elevation);
    if (Number.isFinite(el)) return clamp((el + 6) / 10);
    return sun?.state === "below_horizon" ? 0 : 1;
  }
  return hass.states[bg.night]?.state === "on" ? 0 : 1;
}

/**
 * The colour around the house between its night and its day colour.
 *
 * @param t - The day factor, 0 to 1.
 */
export function backgroundColor(
  night: readonly number[],
  day: readonly number[],
  t: number,
): string {
  const c = night.map((v, i) => Math.round(v + ((day[i] ?? v) - v) * t));
  return `rgb(${c.join(",")})`;
}

/** A colour written `#rrggbb` as its red, green and blue. */
export function hexRgb(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
