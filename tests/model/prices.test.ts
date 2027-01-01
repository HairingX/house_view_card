import { describe, expect, it } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import type { Plan } from "../../src/model/ev.ts";
import {
  cheapest,
  hoursNeeded,
  priceSeries,
  priceText,
  priceTicks,
  priceUnit,
} from "../../src/model/prices.ts";
import type { PricePoint } from "../../src/model/prices.ts";

const H = 3600e3;
const T0 = Date.UTC(2026, 5, 10, 0, 0, 0);

function sensor(attributes: Record<string, unknown>): HassEntity {
  return { entity_id: "sensor.price", state: "1", attributes, last_changed: "", last_updated: "" };
}

function iso(h: number, m = 0): string {
  return new Date(T0 + h * H + m * 60e3).toISOString();
}

function hours(prices: readonly number[], from = 0, fc = false): PricePoint[] {
  return prices.map((p, i) => ({ t: T0 + (from + i) * H, p, fc }));
}

describe("the price hour by hour", () => {
  it("has nothing without a sensor or its lists", () => {
    expect(priceSeries(undefined)).toEqual([]);
    expect(priceSeries(sensor({ raw_today: "x" }))).toEqual([]);
  });

  it("averages shorter prices per hour, published first, then the forecast after them", () => {
    const s = sensor({
      raw_today: [
        { hour: iso(0), price: 1 },
        { start: iso(0, 30), value: 3 },
        { time: iso(1), price: "2.5" },
        { hour: "nonsense", price: 9 },
        { hour: iso(2), price: "x" },
        "junk",
      ],
      raw_tomorrow: [{ hour: iso(2), price: 4 }],
      forecast: [
        { hour: iso(2), price: 99 },
        { hour: iso(3), price: 5 },
      ],
    });
    expect(priceSeries(s)).toEqual([
      { t: T0, p: 2, fc: false },
      { t: T0 + H, p: 2.5, fc: false },
      { t: T0 + 2 * H, p: 4, fc: false },
      { t: T0 + 3 * H, p: 5, fc: true },
    ]);
  });

  it("takes the whole forecast when nothing is published", () => {
    expect(priceSeries(sensor({ forecast: [{ hour: iso(5), price: 1 }] }))).toEqual([
      { t: T0 + 5 * H, p: 1, fc: true },
    ]);
  });
});

describe("prices as people say them", () => {
  it("says the unit the YAML names, else the sensor's currency as its sign", () => {
    expect(priceUnit("øre", "DKK/kWh")).toBe("øre");
    expect(priceUnit(undefined, "DKK/kWh")).toBe("kr");
    expect(priceUnit(undefined, "eur/kWh")).toBe("€");
    expect(priceUnit(undefined, " CHF /kWh")).toBe("CHF");
    expect(priceUnit(undefined, undefined)).toBe("");
  });

  it("gives two decimals below 10 and none above", () => {
    expect(priceText(NaN, "kr", "en")).toBe("");
    expect(priceText(1.4, "kr", "en")).toBe("1.40 kr");
    expect(priceText(85.4, "øre", "en")).toBe("85 øre");
    expect(priceText(-0.5, "", "en")).toBe("-0.50");
  });
});

describe("the cheapest hours", () => {
  const plan = (h: number): Plan => ({
    car: {},
    cap: NaN,
    need: NaN,
    gross: NaN,
    kw: NaN,
    hours: h,
    deadline: null,
    mode: undefined,
    to: NaN,
    bat: NaN,
    lim: NaN,
    room: 0,
  });

  it("needs whole hours, at least one, when the need is known", () => {
    expect(hoursNeeded(null)).toBe(0);
    expect(hoursNeeded(plan(NaN))).toBe(0);
    expect(hoursNeeded(plan(0.01))).toBe(0);
    expect(hoursNeeded(plan(0.4))).toBe(1);
    expect(hoursNeeded(plan(2.2))).toBe(3);
  });

  it("finds no window without a need", () => {
    expect(cheapest(hours([1, 2]), 0, Infinity, T0, true)).toBeNull();
  });

  it("finds the cheapest hours in a row from now on, before the deadline", () => {
    const all = hours([5, 1, 1, 9, 0, 0]);
    expect(cheapest(all, 2, Infinity, T0 + 30 * 60e3, true)).toEqual({
      t: T0 + 4 * H,
      m: 0,
      fc: false,
    });
    expect(cheapest(all, 2, T0 + 4 * H, T0, true)).toEqual({ t: T0 + H, m: 1, fc: false });
  });

  it("skips hours that are not in a row", () => {
    const gap = [...hours([3, 3]), ...hours([0, 0], 5)];
    expect(cheapest(gap, 2, Infinity, T0, true)?.t).toBe(T0 + 5 * H);
    expect(
      cheapest(
        hours([0, 9, 0]).filter((_, i) => i !== 1),
        2,
        Infinity,
        T0,
        true,
      ),
    ).toBeNull();
  });

  it("takes the forecast only when no published hours do, and when it is on", () => {
    const all = [...hours([4], 0), ...hours([1, 1], 1, true)];
    expect(cheapest(all, 1, Infinity, T0, true)).toEqual({ t: T0, m: 4, fc: false });
    expect(cheapest(all, 2, Infinity, T0, true)).toEqual({ t: T0 + H, m: 1, fc: true });
    expect(cheapest(all, 2, Infinity, T0, false)).toBeNull();
    expect(cheapest(hours([2, 1], 0, true), 2, Infinity, T0, true)?.fc).toBe(true);
  });
});

describe("the price scale", () => {
  it("steps by round values to about four levels", () => {
    expect(priceTicks(0, 4)).toEqual({ dec: 0, ticks: [0, 1, 2, 3, 4] });
    expect(priceTicks(0, 0.8)).toEqual({ dec: 1, ticks: [0, 0.2, 0.4, 0.6000000000000001, 0.8] });
    expect(priceTicks(0, 0.1).dec).toBe(3);
    expect(priceTicks(0, 9)).toEqual({ dec: 1, ticks: [0, 2.5, 5, 7.5] });
    expect(priceTicks(0, 0.9).dec).toBe(2);
    expect(priceTicks(0, 9).ticks).toEqual([0, 2.5, 5, 7.5]);
    expect(priceTicks(0, 3.6).ticks).toEqual([0, 1, 2, 3]);
    expect(priceTicks(0, 32).ticks).toEqual([0, 10, 20, 30]);
    expect(priceTicks(0, 0)).toEqual({ dec: 0, ticks: [0] });
  });
});
