import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import "../../src/index.ts";
import { HouseViewCard } from "../../src/ui/card.ts";

describe("the element", () => {
  it("has every member its contract declares", () => {
    const source = readFileSync("src/ui/card.ts", "utf8");
    const declared = [...source.matchAll(/^ {2}declare (\w+): \(/gm)].map((m) => m[1] ?? "");
    expect(declared.length).toBeGreaterThan(200);
    const proto: object = HouseViewCard.prototype;
    expect(declared.filter((name) => typeof Reflect.get(proto, name) !== "function")).toEqual([]);
  });
});
