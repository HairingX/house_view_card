import { describe, expect, it } from "vitest";
import { normalize } from "../../src/config/card.ts";
import { backgroundColor, dayFactor, hexRgb } from "../../src/model/day.ts";
import { fakeHass } from "../fixtures/hass.ts";

const bg = (background: Record<string, unknown>) =>
  normalize({ background, tabs: [{ id: "a", items: [] }] }).background;

describe("how light it is outside", () => {
  it("goes by a light sensor that reads, on a log scale between its thresholds", () => {
    const b = bg({ lux_entity: "sensor.lux", lux_threshold: 10, lux_day: 100 });
    expect(dayFactor(fakeHass({ "sensor.lux": "10" }), b)).toBe(0);
    expect(dayFactor(fakeHass({ "sensor.lux": "100" }), b)).toBe(1);
    expect(dayFactor(fakeHass({ "sensor.lux": "1000" }), b)).toBe(1);
    expect(dayFactor(fakeHass({ "sensor.lux": "0" }), b)).toBe(0);
    expect(dayFactor(fakeHass({ "sensor.lux": "31.6" }), b)).toBeCloseTo(0.5, 2);
  });

  it("keeps the thresholds apart however they are set", () => {
    const b = bg({ lux_entity: "sensor.lux", lux_threshold: 0, lux_day: 0 });
    expect(dayFactor(fakeHass({ "sensor.lux": "0.15" }), b)).toBeCloseTo(1, 9);
  });

  it("goes by the sun's elevation around dusk when the sensor does not read", () => {
    const b = bg({ lux_entity: "sensor.lux" });
    const sun = (elevation: unknown, state = "above_horizon") =>
      dayFactor(fakeHass({ "sensor.lux": "unavailable", "sun.sun": [state, { elevation }] }), b);
    expect(sun(-6)).toBe(0);
    expect(sun(-1)).toBe(0.5);
    expect(sun(4)).toBe(1);
    expect(sun(30)).toBe(1);
  });

  it("goes by whether the sun is up when it gives no elevation", () => {
    const b = bg({});
    expect(dayFactor(fakeHass({ "sun.sun": "below_horizon" }), b)).toBe(0);
    expect(dayFactor(fakeHass({ "sun.sun": "above_horizon" }), b)).toBe(1);
    expect(dayFactor(fakeHass({}), b)).toBe(1);
  });

  it("goes by an entity that is on at night", () => {
    const b = bg({ night: "binary_sensor.dark" });
    expect(dayFactor(fakeHass({ "binary_sensor.dark": "on" }), b)).toBe(0);
    expect(dayFactor(fakeHass({ "binary_sensor.dark": "off" }), b)).toBe(1);
  });
});

describe("the colour around the house", () => {
  it("lies between the night's and the day's", () => {
    expect(backgroundColor([0, 0, 0], [100, 200, 50], 0)).toBe("rgb(0,0,0)");
    expect(backgroundColor([0, 0, 0], [100, 200, 50], 0.5)).toBe("rgb(50,100,25)");
    expect(backgroundColor([10, 20, 30], [], 1)).toBe("rgb(10,20,30)");
  });

  it("is read from #rrggbb", () => {
    expect(hexRgb("#ff8000")).toEqual([255, 128, 0]);
  });
});
