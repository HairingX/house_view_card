import { describe, expect, it } from "vitest";
import { attr, attrNum, attrStr, domainOf, isLive } from "../../src/core/hass.ts";
import { entity } from "../fixtures/hass.ts";

describe("reading Home Assistant's state", () => {
  const s = entity("sensor.power", "5", { unit_of_measurement: "kW", level: "3.5", n: 2 });

  it("reads attributes as they are, as numbers and as strings", () => {
    expect(attr(s, "n")).toBe(2);
    expect(attr(undefined, "n")).toBeUndefined();
    expect(attrNum(s, "level")).toBe(3.5);
    expect(attrNum(null, "level")).toBeNaN();
    expect(attrStr(s, "unit_of_measurement")).toBe("kW");
    expect(attrStr(s, "n")).toBeUndefined();
  });

  it("knows an entity's domain", () => {
    expect(domainOf("light.lamp")).toBe("light");
    expect(domainOf("")).toBe("");
    expect(domainOf("sun")).toBe("sun");
  });

  it("knows a state that can be read", () => {
    expect(isLive(s)).toBe(true);
    expect(isLive(entity("sensor.x", "unknown"))).toBe(false);
    expect(isLive(entity("sensor.x", "unavailable"))).toBe(false);
    expect(isLive(undefined)).toBe(false);
  });
});
