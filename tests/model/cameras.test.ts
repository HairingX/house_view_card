import { describe, expect, it } from "vitest";
import { fixedAspect } from "../../src/model/cameras.ts";

describe("fixedAspect", () => {
  it("reads a format written as a ratio or a number", () => {
    expect(fixedAspect("16/9")).toBeCloseTo(16 / 9);
    expect(fixedAspect("4:3")).toBeCloseTo(4 / 3);
    expect(fixedAspect("3x2")).toBe(1.5);
    expect(fixedAspect(1.33)).toBe(1.33);
  });

  it("has none for auto, nothing, or what cannot be read", () => {
    expect([undefined, null, "auto", "wide", -2, "0/4", { w: 1 }].map(fixedAspect)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
