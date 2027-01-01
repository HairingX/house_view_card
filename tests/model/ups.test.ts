import { describe, expect, it } from "vitest";
import { minutesOf, nearlyEmpty, shutdownMinutes } from "../../src/model/ups.ts";

describe("a UPS's battery", () => {
  it("lasts the minutes its runtime says, whatever its unit", () => {
    expect(minutesOf(2940, "s")).toBe(49);
    expect(minutesOf(2, "h")).toBe(120);
    expect(minutesOf(5, "V")).toBeNaN();
  });

  it("starts the shutdown at the limit that comes first", () => {
    expect(shutdownMinutes(49, 100, 30, 8)).toBeCloseTo(34.3);
    expect(shutdownMinutes(12, 100, 30, 8)).toBe(4);
  });

  it("starts the shutdown at the one limit known, and says nothing without any", () => {
    expect(shutdownMinutes(40, 80, 20, NaN)).toBe(30);
    expect(shutdownMinutes(40, NaN, NaN, 10)).toBe(30);
    expect(shutdownMinutes(40, 80, NaN, NaN)).toBeNaN();
    expect(shutdownMinutes(NaN, 80, 20, 8)).toBeNaN();
    expect(shutdownMinutes(NaN, NaN, 30, 8)).toBeNaN();
    expect(shutdownMinutes(NaN, 0, 30, 8)).toBeNaN();
    expect(shutdownMinutes(40, NaN, 30, 10)).toBe(30);
  });

  it("has no time left under its limit or when empty", () => {
    expect(shutdownMinutes(5, 20, 30, NaN)).toBe(0);
    expect(shutdownMinutes(5, 0, 30, NaN)).toBe(0);
  });

  it("is nearly empty below one and a half times its limit", () => {
    expect([44, 45].map((p) => nearlyEmpty(p, 30))).toEqual([true, false]);
    expect(nearlyEmpty(10, NaN)).toBe(false);
  });
});
