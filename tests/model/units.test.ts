import { describe, expect, it } from "vitest";
import { convert, inCelsius } from "../../src/model/units.ts";

describe("a value in another unit", () => {
  it("is worked out where both measure the same", () => {
    expect(convert(250, "L", "m³")).toBe(0.25);
    expect(convert(0.13, "kW", "W")).toBe(130);
    expect(convert(3.6, "MJ", "kWh")).toBeCloseTo(1);
  });

  it("is as it is without a unit, and not known between two that do not relate", () => {
    expect([convert(5, null, "L"), convert(5, "L", undefined), convert(5, "x", "x")]).toEqual([
      5, 5, 5,
    ]);
    expect(convert(5, "L", "kWh")).toBeNaN();
    expect(convert(5, "x", "L")).toBeNaN();
    expect(convert(5, "L", "x")).toBeNaN();
  });
});

describe("a temperature in °C", () => {
  it("is worked out from its unit", () => {
    expect([inCelsius(212, "°F"), inCelsius(273.15, "K"), inCelsius(20, "°C")]).toEqual([
      100, 0, 20,
    ]);
  });
});
