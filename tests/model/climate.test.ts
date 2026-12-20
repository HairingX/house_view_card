import { describe, expect, it } from "vitest";
import { normalize, type ClimateItem, type EntityItem, type Item } from "../../src/config/card.ts";
import { climateReading, entityLabel, entityOn, fixed, mean } from "../../src/model/climate.ts";
import { entity, fakeHass } from "../fixtures/hass.ts";

const item = (it: Record<string, unknown>): Item | undefined =>
  normalize({ tabs: [{ id: "a", items: [{ at: [0.5, 0.5], ...it }] }] }).tabs[0]?.items[0];
const climate = (it: Record<string, unknown>): ClimateItem => {
  const x = item({ type: "climate", ...it });
  if (x?.type !== "climate") throw new Error("no climate item");
  return x;
};
const ent = (it: Record<string, unknown>): EntityItem => {
  const x = item({ type: "entity", ...it });
  if (x?.type !== "entity") throw new Error("no entity item");
  return x;
};

describe("a room's temperature tile", () => {
  const it0 = climate({
    climate: ["climate.a", "climate.b", "climate.gone"],
    temperature: "sensor.t",
    humidity: "sensor.h",
    floor: "sensor.f",
    co2: "sensor.c",
  });

  it("reads the means of its thermostats and sensors", () => {
    const h = fakeHass({
      "climate.a": ["heat", { current_temperature: 20, temperature: 22, hvac_action: "heating" }],
      "climate.b": ["unavailable", { current_temperature: 99 }],
      "sensor.t": "22",
      "sensor.h": "45.4",
      "sensor.f": "24.25",
      "sensor.c": "1200",
    });
    expect(climateReading(h, it0)).toEqual({
      temperature: "21.0°",
      target: "22.0°",
      humidity: "45%",
      floor: "24.3°",
      co2: "1200 ppm",
      co2High: true,
      co2VeryHigh: false,
      heating: true,
      unavailable: false,
    });
  });

  it("shows a dash for what does not read, and its own CO₂ limits", () => {
    const own = climate({
      climate: "climate.a",
      co2: "sensor.c",
      co2_high: 2000,
      co2_very_high: 3000,
    });
    const r = climateReading(fakeHass({ "sensor.c": "2500" }), own);
    expect(r).toMatchObject({
      temperature: "–",
      target: "–",
      humidity: "–",
      co2High: true,
      co2VeryHigh: false,
      heating: false,
      unavailable: true,
    });
  });

  it("averages only numbers", () => {
    expect(mean([1, NaN, 3])).toBe(2);
    expect(mean([])).toBeNaN();
    expect(fixed(NaN, 1, "°")).toBe("–");
  });
});

describe("an entity's marker", () => {
  it("is on in the states that mean on", () => {
    expect(entityOn(entity("lock.a", "unlocked"))).toBe(true);
    expect(entityOn(entity("lock.a", "locked"))).toBe(false);
    expect(entityOn(undefined)).toBe(false);
  });

  it("reads a number with its unit, rounded as the YAML says", () => {
    const h = fakeHass();
    const plain = ent({ entity: "sensor.a" });
    const two = ent({ entity: "sensor.a", decimals: 2 });
    expect(
      entityLabel(h, plain, entity("sensor.a", "3.14159", { unit_of_measurement: "kW" })),
    ).toBe("3.1 kW");
    expect(entityLabel(h, plain, entity("sensor.a", "31.6", { unit_of_measurement: "%" }))).toBe(
      "32%",
    );
    expect(entityLabel(h, two, entity("sensor.a", "3.14159", { unit_of_measurement: "kW" }))).toBe(
      "3.14 kW",
    );
  });

  it("reads anything else as Home Assistant words it", () => {
    const plain = ent({ entity: "switch.a" });
    const s = entity("switch.a", "on");
    expect(entityLabel(fakeHass(), plain, s)).toBe("on");
    expect(entityLabel(fakeHass({}, { formatEntityState: () => "On" }), plain, s)).toBe("On");
  });
});
