/**
 * The options a house pack may hold, the keys in a configuration that are none of them, and the
 * texts it shows, which may be written in several languages.
 *
 * @packageDocumentation
 */

import { unmarked } from "../core/hyphens.ts";
import { isPhrase, readPhrase, say } from "../core/i18n.ts";
import { isYaml, type Yaml } from "../core/values.ts";

/** What a value may hold: anything, a text, a map of known keys, a list, or a map of free keys. */
export type Shape = AnyShape | TextShape | KeysShape | ListShape | MapShape;

/** A value not looked into: a scalar, an entity, a template, or a map the card passes on. */
export interface AnyShape {
  readonly any: true;
}

/** A text the card shows: one text, or one text per language by Home Assistant's language codes. */
export interface TextShape {
  readonly text: true;
}

/** A map of known keys; with `by`, which further keys it takes depends on one of its values. */
export interface KeysShape {
  readonly keys: Readonly<Record<string, Shape>>;
  readonly by?: {
    readonly key: string;
    readonly shapes: Readonly<Record<string, KeysShape>>;
    /** The kind of a map that does not name it, worked out as the card does. */
    readonly infer?: (value: Yaml) => string | undefined;
  };
  /** Old names of keys, and the name each has now. */
  readonly renamed?: Readonly<Record<string, string>>;
}

/** A list of values of one shape; a single value stands for a list of one. */
export interface ListShape {
  readonly list: Shape;
}

/** A map whose keys are names the configuration chooses, each value of one shape. */
export interface MapShape {
  readonly map: Shape;
}

/** A key the card does not know. */
export interface ConfigIssue {
  /** Where the map holding it is, such as `tabs[0].items[3]`. */
  readonly path: string;
  readonly key: string;
  /** The key meant, when one is near enough or the key was renamed. */
  readonly hint?: string;
  /** Whether the hint is the new name of a renamed key. */
  readonly renamed?: boolean;
  /** Whether the key is known but its value is no text, nor one text per language. */
  readonly text?: boolean;
}

/** Anything. */
export const ANY: AnyShape = { any: true };

/** A text. */
export const TEXT: TextShape = { text: true };

/** The number of letters added, removed, changed or swapped with the next to make one word the other. */
export function distance(a: string, b: string): number {
  // Indexes always lie inside the rows, so Number() only narrows the type.
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap =
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
          ? Number(before[j - 2]) + 1
          : Infinity;
      row[j] = Math.min(
        Number(prev[j]) + 1,
        Number(row[j - 1]) + 1,
        Number(prev[j - 1]) + (a[i - 1] === b[j - 1] ? 0 : 1),
        swap,
      );
    }
    before = prev;
    prev = row;
  }
  return Number(prev[b.length]);
}

/** The known key nearest to one not known: one change in a short word, two in a longer one. */
export function nearest(key: string, known: readonly string[]): string | undefined {
  const most = key.length > 5 ? 2 : 1;
  let best: string | undefined;
  let bestD = most + 1;
  for (const k of known) {
    const d = distance(key, k);
    if (d < bestD) {
      best = k;
      bestD = d;
    }
  }
  return best;
}

/** The keys a map of this shape may hold, and its renamed keys, with the given value of its `by` key. */
function keysOf(shape: KeysShape, value: Yaml): KeysShape {
  if (!shape.by) return shape;
  const kind = shape.by.infer ? shape.by.infer(value) : value[shape.by.key];
  const one = typeof kind === "string" ? shape.by.shapes[kind] : undefined;
  // A kind not named, or not known, may be any of them: only a key none of them has is reported.
  const all = one ? [one] : Object.values(shape.by.shapes);
  return {
    keys: Object.assign({}, shape.keys, ...all.map((s) => s.keys)) as Record<string, Shape>,
    renamed: { ...shape.renamed, ...one?.renamed },
  };
}

/** What is wrong under a key of a map: a value that is no text where one is shown, or its own keys. */
function keyIssues(value: unknown, shape: Shape, path: string, key: string): ConfigIssue[] {
  if ("text" in shape) return isPhrase(value) ? [] : [{ path, key, text: true }];
  return unknownKeys(value, shape, path ? `${path}.${key}` : key);
}

/**
 * Every key in a value that its shape does not have, but those starting with `x-` or `_`, and
 * every key whose value is no text where one is shown.
 */
export function unknownKeys(value: unknown, shape: Shape, path = ""): ConfigIssue[] {
  if ("any" in shape || "text" in shape) return [];
  if ("list" in shape) {
    if (!Array.isArray(value)) return unknownKeys(value, shape.list, path);
    return value.flatMap((v, i) => unknownKeys(v, shape.list, `${path}[${String(i)}]`));
  }
  if (!isYaml(value)) return [];
  if ("map" in shape)
    return Object.entries(value).flatMap(([k, v]) => keyIssues(v, shape.map, path, k));
  const { keys, renamed } = keysOf(shape, value);
  const out: ConfigIssue[] = [];
  for (const [k, v] of Object.entries(value)) {
    // a place to define YAML anchors, as the x- keys of a Docker Compose file are
    if (k.startsWith("x-") || k.startsWith("_")) continue;
    const known = keys[k];
    if (known) {
      out.push(...keyIssues(v, known, path, k));
      continue;
    }
    const now = renamed?.[k];
    const hint = now ?? nearest(k, Object.keys(keys));
    out.push({
      path,
      key: k,
      ...(hint ? { hint } : {}),
      ...(now ? { renamed: true } : {}),
    });
  }
  return out;
}

/** An issue as a line to read. */
export function issueText(i: ConfigIssue): string {
  const where = i.path ? `${i.path}: ` : "";
  if (i.renamed) return `${where}${i.key} is now called ${String(i.hint)}`;
  if (i.text)
    return `${where}${i.key} must be a text, or one text per language: { en: Open, da: Åbn }`;
  return `${where}${i.key} is not an option${i.hint ? `; did you mean ${i.hint}?` : ""}`;
}

/** A JSON Schema, as plain data. */
export type JsonSchema = Readonly<Record<string, unknown>>;

/** A language code as Home Assistant writes it: `da`, `en`, `pt-BR`. */
const LANGUAGE_CODE = "^[a-zA-Z]{2,3}(-[a-zA-Z0-9]+)*$";

/** Keys a configuration may add for itself: YAML anchors. */
const OWN_KEYS = { "^(x-|_)": {} };

/** The shapes reached more than once from this one, or from themselves: each is written once. */
function shared(root: Shape): Map<Shape, string> {
  const seen = new Set<Shape>();
  const names = new Map<Shape, string>();
  const walk = (s: Shape): void => {
    if ("any" in s) return;
    if (seen.has(s)) {
      if (!names.has(s)) names.set(s, `s${String(names.size + 1)}`);
      return;
    }
    seen.add(s);
    if ("text" in s) return;
    if ("list" in s) walk(s.list);
    else if ("map" in s) walk(s.map);
    else
      for (const v of [s.keys, ...Object.values(s.by?.shapes ?? {}).map((k) => k.keys)])
        Object.values(v).forEach(walk);
  };
  walk(root);
  return names;
}

/** One shape as a JSON Schema, a shared one as a reference to its definition. */
function schemaOf(shape: Shape, names: ReadonlyMap<Shape, string>, top = false): JsonSchema {
  const name = names.get(shape);
  if (name && !top) return { $ref: `#/definitions/${name}` };
  if ("any" in shape) return {};
  if ("text" in shape)
    return {
      anyOf: [
        { type: ["string", "number", "null"] },
        {
          type: "object",
          minProperties: 1,
          propertyNames: { pattern: LANGUAGE_CODE },
          additionalProperties: { type: ["string", "number"] },
        },
      ],
    };
  if ("list" in shape) {
    const one = schemaOf(shape.list, names);
    return { if: { type: "array" }, then: { items: one }, else: one };
  }
  if ("map" in shape)
    return {
      if: { type: "object" },
      then: { additionalProperties: schemaOf(shape.map, names), patternProperties: OWN_KEYS },
    };
  const props = (keys: Readonly<Record<string, Shape>>): Record<string, JsonSchema> =>
    Object.fromEntries(
      Object.entries(keys)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, schemaOf(v, names)]),
    );
  const by = shape.by;
  const kinds = by ? Object.entries(by.shapes) : [];
  // Every kind's keys are allowed by name. What one holds is checked where the map names its
  // kind, or everywhere when every kind that has the key holds the same there.
  const named = Object.fromEntries(
    [...new Set(kinds.flatMap(([, k]) => Object.keys(k.keys)))].map((key): [string, JsonSchema] => {
      const all = new Set(kinds.map(([, k]) => k.keys[key]).filter((v) => v !== undefined));
      const [one] = all;
      return [key, all.size === 1 && one ? schemaOf(one, names) : {}];
    }),
  );
  const properties = { ...Object.fromEntries(Object.entries(named).sort()), ...props(shape.keys) };
  const then: JsonSchema = {
    properties,
    patternProperties: OWN_KEYS,
    additionalProperties: false,
    ...(by
      ? {
          allOf: kinds.map(([kind, k]) => ({
            if: { properties: { [by.key]: { const: kind } }, required: [by.key] },
            then: { properties: props(k.keys) },
          })),
        }
      : {}),
  };
  return { if: { type: "object" }, then };
}

/**
 * A shape as a JSON Schema (draft-07) that holds what the check holds: a map is only looked into
 * where the value is one, and a single value stands for a list of one. A shape reached more than
 * once is written once, under `definitions`.
 */
export function toJsonSchema(shape: Shape): JsonSchema {
  const names = shared(shape);
  const body = schemaOf(shape, names, true);
  if (!names.size) return body;
  const definitions = Object.fromEntries(
    [...names].map(([s, n]) => [n, s === shape ? { $ref: "#" } : schemaOf(s, names, true)]),
  );
  return { ...body, definitions };
}

/**
 * A value with every text its shape shows in one language: a text written per language becomes
 * the one for that language, a map that is no text is left out, and the rest stays as written.
 * The marks where a word may be broken are taken out, and kept for where it is.
 *
 * @param lang - Home Assistant's language code; without one, the language Home Assistant shows.
 */
export function speak(value: unknown, shape: Shape, lang?: string): unknown {
  if ("any" in shape) return value;
  if ("text" in shape) {
    if (!isYaml(value)) return typeof value === "string" ? unmarked(value) : value;
    const phrase = readPhrase(value);
    return phrase === undefined ? undefined : unmarked(say(phrase, lang));
  }
  if ("list" in shape)
    return Array.isArray(value)
      ? value.map((v: unknown) => speak(v, shape.list, lang))
      : speak(value, shape.list, lang);
  if (!isYaml(value)) return value;
  if ("map" in shape)
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, speak(v, shape.map, lang)]),
    );
  const { keys, renamed } = keysOf(shape, value);
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      const known = keys[k] ?? keys[renamed?.[k] ?? ""];
      return [k, known ? speak(v, known, lang) : v];
    }),
  );
}
