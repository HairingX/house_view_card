/**
 * A UPS, worked out: how long its battery lasts in minutes, when the shutdown starts, and
 * whether it is nearly empty.
 *
 * @packageDocumentation
 */

/** What a duration's unit is in minutes. */
const MINUTES: Readonly<Record<string, number>> = {
  ms: 1 / 60000,
  s: 1 / 60,
  min: 1,
  h: 60,
  d: 1440,
};

/** A duration in minutes; NaN for a unit that is none of time. */
export function minutesOf(value: number, unit: unknown): number {
  return value * (MINUTES[String(unit)] ?? NaN);
}

/**
 * The minutes until the shutdown starts, when the battery runs from now: at the limit of its
 * charge or of its time left, whichever comes first, and never below 0. The charge is taken to
 * fall evenly. NaN where the time left or both limits are not known.
 */
export function shutdownMinutes(
  runtime: number,
  charge: number,
  lowCharge: number,
  lowRuntime: number,
): number {
  if (!Number.isFinite(runtime)) return NaN;
  const byCharge = Number.isFinite(charge + lowCharge)
    ? charge > 0
      ? (runtime * (charge - lowCharge)) / charge
      : 0
    : NaN;
  const known = [byCharge, runtime - lowRuntime].filter((m) => Number.isFinite(m));
  return known.length ? Math.max(0, Math.min(...known)) : NaN;
}

/** How full the battery must be, as a share of its limit, not to be drawn as nearly empty. */
const NEAR = 1.5;

/** Whether the battery is near the charge at which the shutdown starts. */
export function nearlyEmpty(charge: number, lowCharge: number): boolean {
  return charge < lowCharge * NEAR;
}
