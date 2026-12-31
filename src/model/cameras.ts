/**
 * A camera tile's format.
 *
 * @packageDocumentation
 */

/**
 * The format written for a tile (`16/9`, `4:3`, `1.33`) as width over height; null when there is
 * none, it is `auto`, or it cannot be read.
 */
export function fixedAspect(v: unknown): number | null {
  if ((typeof v !== "string" && typeof v !== "number") || v === "auto") return null;
  const parts = String(v).split(/[/:x]/).map(Number);
  const a = Number(parts[0]);
  const b = parts[1];
  const r = b ? a / b : a;
  return r > 0 ? r : null;
}
