import { describe, expect, it } from "vitest";
import {
  bool,
  either,
  isYaml,
  list,
  listOf,
  nonEmpty,
  num,
  or,
  point,
  str,
  strings,
  text,
  toNum,
  truthy,
  yaml,
} from "../../src/core/values.ts";

describe("the readers of what the YAML gives", () => {
  it("tell a mapping from anything else", () => {
    expect(isYaml({ a: 1 })).toBe(true);
    expect(isYaml([1])).toBe(false);
    expect(isYaml(null)).toBe(false);
    expect(isYaml("x")).toBe(false);
    expect(yaml({ a: 1 })).toEqual({ a: 1 });
    expect(yaml("x")).toEqual({});
  });

  it("read strings, numbers and booleans, or nothing", () => {
    expect(str("a")).toBe("a");
    expect(str(1)).toBeUndefined();
    expect(nonEmpty("a")).toBe("a");
    expect(nonEmpty("")).toBeNull();
    expect(nonEmpty(1)).toBeNull();
    expect(num(2)).toBe(2);
    expect(num(Infinity)).toBeUndefined();
    expect(num("2")).toBeUndefined();
    expect(bool(false)).toBe(false);
    expect(bool("true")).toBeUndefined();
  });

  it("read a value or a list of them as a list", () => {
    expect(list(undefined)).toEqual([]);
    expect(list(null)).toEqual([]);
    expect(list("a")).toEqual(["a"]);
    expect(list(["a", 1])).toEqual(["a", 1]);
    expect(strings(["a", 1, "b"])).toEqual(["a", "b"]);
    expect(listOf("")).toEqual([]);
    expect(listOf("a")).toEqual(["a"]);
    const given = ["a"];
    expect(listOf(given)).not.toBe(given);
  });

  it("read a place on the picture only from two numbers", () => {
    expect(point([0.1, 0.2, 9])).toEqual([0.1, 0.2]);
    expect(point([0.1])).toBeUndefined();
    expect(point(["0.1", 0.2])).toBeUndefined();
    expect(point("x")).toBeUndefined();
  });

  it("parse numbers and pick as || does", () => {
    expect(toNum("2.5 kW")).toBe(2.5);
    expect(toNum(undefined)).toBeNaN();
    expect(either("", "b")).toBe("b");
    expect(either("a", "b")).toBe("a");
    expect(or(0, 5)).toBe(5);
    expect(or(3, 5)).toBe(3);
    expect(truthy("")).toBe(false);
    expect(text(3)).toBe("3");
  });
});
