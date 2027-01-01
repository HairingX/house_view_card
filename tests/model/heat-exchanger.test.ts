import { describe, expect, it } from "vitest";
import {
  flowSeconds,
  heatLayout,
  heatPower,
  litresPerHour,
} from "../../src/model/heat-exchanger.ts";

describe("where a heating unit's parts are drawn", () => {
  it("one exchanger over the other, the returns at the outer edges and the supply between them", () => {
    const l = heatLayout(344, ["a", "b"], 2);
    const [a, b] = l.exchangers;
    expect(l.height).toBe(352);
    expect(l.supply).toBe(176);
    expect([a?.circuit, a?.top, a?.bottom, a?.return, a?.supply]).toEqual(["a", 12, 168, 36, 144]);
    expect([b?.circuit, b?.top, b?.bottom, b?.return, b?.supply]).toEqual([
      "b",
      184,
      340,
      316,
      208,
    ]);
  });

  it("leaves room on a phone to see the water between an exchanger and its panel", () => {
    const l = heatLayout(344, ["a"], 2);
    expect(l.panelX - l.x - l.w).toBeGreaterThan(30);
  });

  it("one exchanger alone is half as high, its supply below its return", () => {
    const l = heatLayout(520, ["a"], 0);
    expect(l.height).toBe(180);
    expect(l.supply).toBe(l.exchangers[0]?.supply);
    expect(l.panelW).toBe(196);
  });

  it("is higher where a panel has more rows", () => {
    expect(heatLayout(344, ["a"], 3).height).toBe(heatLayout(344, ["a"], 2).height + 16);
  });
});

describe("the water's speed", () => {
  it("is higher the more the valve is open, within its limits", () => {
    expect([0, 50, 100, 150, -5].map(flowSeconds)).toEqual([2.6, 1.8, 1, 1, 2.6]);
  });

  it("is a common one where the valve is not known", () => {
    expect(flowSeconds(NaN)).toBe(1.4);
  });
});

describe("the heat water takes up", () => {
  it("comes from its flow and the temperatures after and before", () => {
    expect(heatPower(420, "L/h", 50.2, 8.9, "°C")).toBeCloseTo(20.17, 2);
    expect(heatPower(7, "L/min", 50.2, 8.9, "°C")).toBeCloseTo(20.17, 2);
    expect(heatPower(0.42, "m³/h", 50.2, 8.9, "°C")).toBeCloseTo(20.17, 2);
  });

  it("counts a difference in °F as the smaller one it is", () => {
    expect(heatPower(420, "L/h", 122.36, 48.02, "°F")).toBeCloseTo(20.17, 2);
  });

  it("is not known for a flow in a unit the card does not know", () => {
    expect(heatPower(420, "%", 50, 9, "°C")).toBeNaN();
    expect(heatPower(420, undefined, 50, 9, "°C")).toBeNaN();
  });
});

describe("a flow in litres an hour", () => {
  it("is worked out from its unit, and not known for another", () => {
    expect(["L/h", "m³/h", "m3/h", "L/min"].map((u) => litresPerHour(2, u))).toEqual([
      2, 2000, 2000, 120,
    ]);
    expect(litresPerHour(2, "gpm")).toBeNaN();
  });
});
