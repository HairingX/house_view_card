import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOUSE, MANIFEST } from "../../src/config/house-schema.ts";
import Ajv from "ajv";
import {
  ANY,
  speak,
  TEXT,
  toJsonSchema,
  unknownKeys,
  type JsonSchema,
  type KeysShape,
  type Shape,
} from "../../src/config/schema.ts";

/** The schema as a file: its JSON, two spaces in, and a newline at the end. */
function file(title: string, shape: KeysShape): string {
  const schema: JsonSchema = {
    $schema: "http://json-schema.org/draft-07/schema#",
    title,
    ...toJsonSchema(shape),
  };
  return `${JSON.stringify(schema, null, 2)}\n`;
}

const FILES: readonly (readonly [string, string, KeysShape])[] = [
  ["docs/house.schema.json", "House View Card configuration", HOUSE],
  ["docs/house-pack.schema.json", "House View Card house pack manifest", MANIFEST],
];

describe("the JSON Schemas in the docs", () => {
  it.each(FILES)("%s is the card's own options, as the card checks them", (path, title, shape) => {
    const want = file(title, shape);
    // UPDATE_SCHEMA=1 writes them anew after a change to the options
    if (process.env.UPDATE_SCHEMA) writeFileSync(path, want);
    expect(readFileSync(path, "utf8")).toBe(want);
  });
});

describe("a shape as a JSON Schema", () => {
  it("looks into a map only where the value is one, and takes one value for a list of one", () => {
    expect(toJsonSchema(ANY)).toEqual({});
    expect(toJsonSchema({ list: ANY })).toEqual({
      if: { type: "array" },
      then: { items: {} },
      else: {},
    });
    expect(toJsonSchema({ map: ANY })).toEqual({
      if: { type: "object" },
      then: { additionalProperties: {}, patternProperties: { "^(x-|_)": {} } },
    });
    expect(
      toJsonSchema({
        keys: { b: ANY },
        by: {
          key: "type",
          shapes: { one: { keys: { a: ANY, c: { list: ANY } } }, two: { keys: { c: ANY } } },
        },
      }),
    ).toEqual({
      if: { type: "object" },
      then: {
        properties: { a: {}, b: {}, c: {} },
        patternProperties: { "^(x-|_)": {} },
        additionalProperties: false,
        allOf: [
          {
            if: { properties: { type: { const: "one" } }, required: ["type"] },
            then: {
              properties: { a: {}, c: { if: { type: "array" }, then: { items: {} }, else: {} } },
            },
          },
          {
            if: { properties: { type: { const: "two" } }, required: ["type"] },
            then: { properties: { c: {} } },
          },
        ],
      },
    });
    expect(toJsonSchema({ keys: { a: ANY } })).toEqual({
      if: { type: "object" },
      then: {
        properties: { a: {} },
        patternProperties: { "^(x-|_)": {} },
        additionalProperties: false,
      },
    });
  });
  it("writes a shape that holds itself once, and refers to it by name", () => {
    const node: { keys: Record<string, KeysShape> } = { keys: {} };
    node.keys.child = node;
    const object = (child: JsonSchema): JsonSchema => ({
      if: { type: "object" },
      then: {
        properties: { child },
        patternProperties: { "^(x-|_)": {} },
        additionalProperties: false,
      },
    });
    expect(toJsonSchema(node)).toEqual({
      ...object({ $ref: "#/definitions/s1" }),
      definitions: { s1: { $ref: "#" } },
    });
  });
});

describe("a text in the JSON Schema", () => {
  const schema = toJsonSchema({ keys: { name: TEXT, title: TEXT } });
  const valid = new Ajv().compile(schema);

  it("is written once, and referred to where it is shown", () => {
    expect(schema).toMatchObject({
      then: { properties: { name: { $ref: "#/definitions/s1" } } },
      definitions: { s1: { anyOf: [{ type: ["string", "number", "null"] }, { type: "object" }] } },
    });
  });

  it("takes one text, a number, or one text per language code", () => {
    expect(valid({ name: "Open", title: 2 })).toBe(true);
    expect(valid({ name: { en: "Open", da: "Åbn", "pt-BR": "Abrir" } })).toBe(true);
    expect(valid({ name: null })).toBe(true);
  });

  it("takes no list, no yes or no, no empty map and no map of anything but texts by language", () => {
    expect(valid({ name: ["Open"] })).toBe(false);
    expect(valid({ name: true })).toBe(false);
    expect(valid({ name: {} })).toBe(false);
    expect(valid({ name: { english: "Open" } })).toBe(false);
    expect(valid({ name: { en: ["Open"] } })).toBe(false);
  });
});

describe("the texts the card shows", () => {
  /** Every place in a shape that holds a text, as a path; a shape within itself is not entered again. */
  function textPaths(shape: Shape, path: string, seen: ReadonlySet<Shape>): string[] {
    if ("text" in shape) return [path];
    if ("any" in shape || seen.has(shape)) return [];
    const inside = new Set([...seen, shape]);
    if ("list" in shape) return textPaths(shape.list, `${path}[]`, inside);
    if ("map" in shape) return textPaths(shape.map, `${path}.*`, inside);
    const of = (keys: Readonly<Record<string, Shape>>, at: string): string[] =>
      Object.entries(keys).flatMap(([k, v]) => textPaths(v, `${at}.${k}`, inside));
    return [
      ...of(shape.keys, path),
      ...Object.entries(shape.by?.shapes ?? {}).flatMap(([kind, v]) =>
        of(v.keys, `${path}(${kind})`),
      ),
    ];
  }

  it("are every name, title, label and text of the configuration that the card shows as written", () => {
    const paths = new Set(textPaths(HOUSE, "", new Set()));
    for (const p of [
      ".tabs[].name",
      ".tabs[].items[](cover_room).favorites[].name",
      ".tabs[].items[](cover_room).groups[].name",
      ".tabs[].items[](cover).group_name",
      ".tabs[].items[](motion).sensors[].name",
      ".tabs[].items[](light).name",
      ".tabs[].items[](light).bins[].name",
      ".rooms[].name",
      ".rooms[].media.name",
      ".controls[].name",
      ".controls[](compass).actions[].name",
      ".controls[](buttons).actions[].name",
      ".warnings.rules[].name",
      ".warnings.rules[].text",
      ".windows.*.title",
      ".windows.*.tabs[].title",
      ".windows.*.status[].text",
      ".windows.*.status[].button",
      ".windows.*.status[].default",
      ".windows.*.blocks[].title",
      ".windows.*.blocks[](levels).label",
      ".windows.*.blocks[](levels).names.*",
      ".windows.*.blocks[](options).options.*",
      ".windows.*.blocks[](tiles).items[].label",
      ".windows.*.blocks[](tiles).items[].secondary_label",
      ".windows.*.blocks[](buttons).items[].label",
      ".windows.*.blocks[](history).shade.label",
      ".windows.*.blocks[](device).label",
      ".windows.*.hero(hvac).efficiency_label",
      ".windows.*.hero(hvac).fans[].name",
      ".windows.*.hero(hvac).modes[].detail",
      ".windows.*.hero(timer).phases[].name",
      ".windows.*.hero(timer).remote_off_text",
      ".windows.*.hero(tank).low_text",
      ".windows.*.hero(thermostat).state_text",
      ".windows.*.hero(rooms).off_text",
      ".ev.title",
      ".ev.charger.name",
      ".ev.charger.costs[].name",
      ".ev.charger.more[].title",
      ".ev.cars[].name",
      ".ev.cars[].controls[].label",
      ".ev.cars[].settings[].title",
      ".music.rooms[].name",
      ".music.speakers[].name",
      ".music.stereo.name",
      ".music.people[].name",
    ])
      expect(paths, p).toContain(p);
  });
});

describe("the texts of a climate with several climate entities", () => {
  it("are spoken and checked also in its alerts and blocks given for each climate entity", () => {
    const item = (label: unknown) => ({
      tabs: [
        {
          id: "a",
          items: [
            {
              type: "climate",
              climate: ["climate.a", "climate.b"],
              alerts: [
                [{ entity: "binary_sensor.a", label }],
                [{ entity: "binary_sensor.b", label }],
              ],
              blocks: [
                [{ type: "options", entity: "select.a", label }],
                [{ type: "list", title: label }],
              ],
            },
          ],
        },
      ],
    });
    expect(speak(item({ en: "Mode", da: "Tilstand" }), HOUSE, "da")).toEqual(item("Tilstand"));
    expect(unknownKeys(item({}), HOUSE).map((i) => `${i.path} ${i.key}`)).toEqual([
      "tabs[0].items[0].alerts[0][0] label",
      "tabs[0].items[0].alerts[1][0] label",
      "tabs[0].items[0].blocks[0][0] label",
      "tabs[0].items[0].blocks[1][0] title",
    ]);
  });
});
