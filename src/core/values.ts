/**
 * Readers that narrow a value from the YAML, or from anything else not typed, to what the card
 * needs. None of them throws: what is not of the kind asked for reads as absent.
 *
 * @packageDocumentation
 */

/** A mapping from the YAML, its values not yet read. */
export type Yaml = Readonly<Record<string, unknown>>;

/** A place on the picture: x and y as fractions of its width and height. */
export type Point = readonly [number, number];

/** Whether the value is a mapping (an object, not an array). */
export function isYaml(value: unknown): value is Yaml {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value as a mapping, or an empty one. */
export function yaml(value: unknown): Yaml {
  return isYaml(value) ? value : {};
}

/** The value as a string, or undefined. */
export function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** The value as a string that is not empty, or null. */
export function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** The value as a finite number, or undefined. */
export function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** The value as a boolean, or undefined. */
export function bool(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

/** A value or a list of them as a list, as `[].concat(value)` makes it: absent is empty. */
export function list(value: unknown): readonly unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? (value as readonly unknown[]) : [value];
}

/** A string or a list as a list of its strings; anything else in it is left out. */
export function strings(value: unknown): string[] {
  return list(value).filter((v): v is string => typeof v === "string");
}

/** The value as a place on the picture, or undefined when it is no pair of numbers. */
export function point(value: unknown): Point | undefined {
  if (!Array.isArray(value) || value.length < 2) return undefined;
  const [x, y] = value as readonly unknown[];
  return typeof x === "number" && typeof y === "number" ? [x, y] : undefined;
}

/** The value parsed as a number, as `parseFloat` does it: NaN when it is none. */
export function toNum(value: unknown): number {
  return parseFloat(String(value));
}

/** The first value when it is truthy, else the second: what `a || b` picks. */
export function either(a: unknown, b: unknown): unknown {
  if (a) return a;
  return b;
}

/** A value or a list of them as a new list, as `[].concat(value || [])` makes it: falsy is empty. */
export function listOf(value: unknown): unknown[] {
  return value ? [...list(value)] : [];
}

/** What is falsy: `||` passes over it. */
export type Falsy = null | undefined | false | 0 | "";

/** Whether the value is truthy, as `if (value)` reads it. */
export function truthy<T>(value: T): value is Exclude<T, Falsy> {
  return !!value;
}

/** The first value when it is truthy, else the second: `a || b`, typed. */
export function or<A, B>(a: A, b: B): Exclude<A, Falsy> | B {
  return truthy(a) ? a : b;
}

/** The value as text, as `String(value)` makes it. */
export function text(value: unknown): string {
  return String(value);
}
