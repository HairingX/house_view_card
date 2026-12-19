import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOUSE, MANIFEST } from "../../src/config/house-schema.ts";
import { ANY, toJsonSchema, type JsonSchema, type KeysShape } from "../../src/config/schema.ts";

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
