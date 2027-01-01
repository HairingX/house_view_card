/**
 * Values in one unit worked out in another, as entities of one device may be set to show different
 * ones.
 *
 * @packageDocumentation
 */

/** What a unit measures, and how much of that kind's first unit it is. */
const UNITS: Readonly<Record<string, readonly [kind: string, factor: number]>> = {
  L: ["volume", 1],
  l: ["volume", 1],
  mL: ["volume", 0.001],
  "m³": ["volume", 1000],
  m3: ["volume", 1000],
  gal: ["volume", 3.785411784],
  "ft³": ["volume", 28.316846592],
  CCF: ["volume", 2831.6846592],
  Wh: ["energy", 1],
  kWh: ["energy", 1000],
  MWh: ["energy", 1e6],
  MJ: ["energy", 1e6 / 3600],
  GJ: ["energy", 1e9 / 3600],
  mW: ["power", 0.001],
  W: ["power", 1],
  kW: ["power", 1000],
  MW: ["power", 1e6],
};

const text = (v: unknown): string => String(v);

/**
 * A value in another unit. One without a unit is taken to be in the other's already; NaN where
 * the card does not know how the two relate.
 */
export function convert(v: number, from: unknown, to: unknown): number {
  if (from === to || from == null || to == null) return v;
  const [kind, a] = UNITS[text(from)] ?? [text(from), NaN];
  const [other, b] = UNITS[text(to)] ?? [text(to), NaN];
  return kind === other ? (v * a) / b : NaN;
}

/** A temperature in °C, from its unit; one without a unit is in °C already. */
export function inCelsius(v: number, unit: unknown): number {
  return unit === "°F" ? ((v - 32) * 5) / 9 : unit === "K" ? v - 273.15 : v;
}
