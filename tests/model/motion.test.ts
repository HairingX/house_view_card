import { describe, expect, it } from "vitest";
import type { Hass, HassEntity } from "../../src/core/hass.ts";
import { normItem, type MotionItem } from "../../src/config/card.ts";
import { ago, motionState } from "../../src/model/motion.ts";

const NOW = Date.parse("2026-03-10T12:00:00Z");

function ent(id: string, state: string, minutesAgo = 0): HassEntity {
  const t = new Date(NOW - minutesAgo * 60000).toISOString();
  return { entity_id: id, state, attributes: {}, last_changed: t, last_updated: t };
}

function hass(...states: HassEntity[]): Hass {
  return {
    states: Object.fromEntries(states.map((s) => [s.entity_id, s])),
    callService: () => undefined,
  };
}

function motion(raw: Record<string, unknown>): MotionItem {
  const it = normItem({ type: "motion", at: [0.5, 0.5], ...raw }, "home");
  if (it?.type !== "motion") throw new Error("no motion item");
  return it;
}

const both = motion({
  occupancy: "binary_sensor.occ",
  sensors: [
    { entity: "binary_sensor.pir", type: "pir" },
    { entity: "binary_sensor.radar", type: "mmwave" },
  ],
});

describe("ago", () => {
  it("says a time span the short way", () => {
    expect([0, 59000, 5 * 60000, 90 * 60000, 2 * 86400000].map(ago)).toEqual([
      "now",
      "1m",
      "5m",
      "2h",
      "2d",
    ]);
  });
});

describe("motionState", () => {
  it("follows occupancy, and movement only from sensors that see it", () => {
    expect(
      motionState(
        both,
        hass(ent("binary_sensor.occ", "on"), ent("binary_sensor.radar", "on")),
        NOW,
      ),
    ).toEqual({
      occ: true,
      mov: false,
      unavailable: false,
      text: "",
    });
    expect(
      motionState(both, hass(ent("binary_sensor.occ", "off"), ent("binary_sensor.pir", "on")), NOW),
    ).toMatchObject({
      occ: false,
      mov: true,
      text: "",
    });
  });

  it("takes occupancy from its sensors when it has none of its own", () => {
    const only = motion({ sensors: [{ entity: "binary_sensor.radar", type: "presence" }] });
    expect(motionState(only, hass(ent("binary_sensor.radar", "on")), NOW).occ).toBe(true);
  });

  it("says what a sensor with a name of its own saw", () => {
    const door = motion({
      sensors: [{ entity: "binary_sensor.person", type: "motion", name: "Person" }],
    });
    expect(motionState(door, hass(ent("binary_sensor.person", "on")), NOW).text).toBe("Person");
  });

  it("says how long ago it last saw someone, or that it is offline", () => {
    expect(
      motionState(
        both,
        hass(ent("binary_sensor.occ", "off", 5), ent("binary_sensor.pir", "off", 90)),
        NOW,
      ).text,
    ).toBe("5m");
    expect(
      motionState(
        both,
        hass(ent("binary_sensor.occ", "unknown"), ent("binary_sensor.radar", "on")),
        NOW,
      ).text,
    ).toBe("");
    expect(
      motionState(
        both,
        hass(ent("binary_sensor.occ", "unavailable"), ent("binary_sensor.pir", "unknown")),
        NOW,
      ),
    ).toMatchObject({ unavailable: true, text: "Offline" });
  });
});
