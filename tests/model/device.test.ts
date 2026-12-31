import { describe, expect, it } from "vitest";
import type { Hass, HassEntity } from "../../src/core/hass.ts";
import {
  deviceAction,
  deviceGroup,
  deviceIds,
  deviceOrder,
  groupNames,
  isRisky,
  rowName,
  rowValue,
  showsSince,
} from "../../src/model/device.ts";

function entity(id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  return { entity_id: id, state, attributes, last_changed: "", last_updated: "" };
}

function hassOf(entities: HassEntity[], more: Partial<Hass> = {}): Hass {
  return {
    states: Object.fromEntries(entities.map((e) => [e.entity_id, e])),
    callService: () => undefined,
    ...more,
  };
}

describe("deviceGroup", () => {
  it("puts what switches, what commands, what reports and the rest apart", () => {
    expect(deviceGroup("switch.a", null)).toBe(0);
    expect(deviceGroup("switch.a", "config")).toBe(3);
    expect(deviceGroup("button.a", "config")).toBe(1);
    expect(deviceGroup("button.a", "diagnostic")).toBe(3);
    expect(deviceGroup("sensor.a", undefined)).toBe(2);
    expect(deviceGroup("sensor.a", "diagnostic")).toBe(3);
  });
});

describe("deviceOrder", () => {
  it("orders by domain, whatever the id says", () => {
    expect(deviceOrder("switch.tab_screen")).toBe(0);
    expect(deviceOrder("switch.a")).toBe(0);
    expect(deviceOrder("number.a")).toBe(1);
    expect(deviceOrder("binary_sensor.a")).toBe(3);
    expect(deviceOrder("update.a")).toBe(4);
  });
});

describe("groupNames", () => {
  it("calls the first group switches when nothing can be switched", () => {
    expect(groupNames(false)[0]).toBe("Controls");
    expect(groupNames(true)[0]).toBe("Switches");
  });
});

describe("deviceIds", () => {
  const h = hassOf(
    [
      entity("sensor.b", "1"),
      entity("sensor.a", "1"),
      entity("switch.x", "on"),
      entity("button.restart", "unknown"),
      entity("sensor.hidden", "1"),
      entity("sensor.other", "1"),
      entity("number.cfg", "1"),
    ],
    {
      entities: {
        "sensor.b": { device_id: "d" },
        "sensor.a": { device_id: "d" },
        "switch.x": { device_id: "d" },
        "button.restart": { device_id: "d" },
        "sensor.hidden": { device_id: "d", hidden: true },
        "sensor.other": { device_id: "e" },
        "sensor.nostate": { device_id: "d" },
        "number.cfg": { device_id: "d", entity_category: "config" },
      },
    },
  );

  it("lists the device's shown entities with a state, grouped and ordered", () => {
    expect(deviceIds(h, "d", false)).toEqual([
      "switch.x",
      "button.restart",
      "sensor.a",
      "sensor.b",
      "number.cfg",
    ]);
  });

  it("puts the entities ui.device_first names on top, in its order, even a folded setting", () => {
    expect(deviceIds(h, "d", false, ["number.cfg", "sensor.b", "sensor.elsewhere"])).toEqual([
      "number.cfg",
      "sensor.b",
      "switch.x",
      "button.restart",
      "sensor.a",
    ]);
    expect(deviceGroup("number.cfg", "config", ["number.cfg"])).toBe(0);
  });

  it("leaves the buttons out when read-only", () => {
    expect(deviceIds(h, "d", true)).not.toContain("button.restart");
    expect(deviceIds(hassOf([]), "d", true)).toEqual([]);
  });
});

describe("deviceAction and isRisky", () => {
  it("switches, presses or opens", () => {
    expect(["fan.a", "input_button.a", "sensor.a"].map(deviceAction)).toEqual([
      "toggle",
      "press",
      null,
    ]);
  });

  it("holds a restart, or what ui.hold_to_press names", () => {
    expect(isRisky("button.Reboot", undefined)).toBe(true);
    expect(isRisky("button.ring", undefined)).toBe(false);
    expect(isRisky("button.ring", "ring")).toBe(true);
  });
});

describe("rowName", () => {
  it("leaves out the device's name the entity's starts with", () => {
    const st = entity("sensor.a", "1", { friendly_name: "Plug Power" });
    expect(rowName(st, "sensor.a", "Plug")).toBe("Power");
    expect(rowName(entity("sensor.a", "1", { friendly_name: "Plug" }), "sensor.a", "Plug")).toBe(
      "Plug",
    );
    expect(rowName(st, "sensor.a", "")).toBe("Plug Power");
    expect(rowName(undefined, "sensor.a", "Plug")).toBe("sensor.a");
  });
});

describe("showsSince", () => {
  it("is for a state, not for a number, a time or a command", () => {
    expect(showsSince("switch.a", entity("switch.a", "on"))).toBe(true);
    expect(showsSince("switch.a", undefined)).toBe(false);
    expect(showsSince("button.a", entity("button.a", "on"))).toBe(false);
    expect(showsSince("sensor.a", entity("sensor.a", "12"))).toBe(false);
    expect(showsSince("sensor.a", entity("sensor.a", "x", { device_class: "timestamp" }))).toBe(
      false,
    );
    expect(showsSince("sensor.a", entity("sensor.a", "2026-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("rowValue", () => {
  const h = hassOf([]);

  it("says unavailable, what a command does, or the state", () => {
    expect(rowValue("switch.a", entity("switch.a", "unavailable"), h)).toBe("Unavailable");
    expect(rowValue("button.restart", entity("button.restart", "x"), h)).toBe("Hold");
    expect(rowValue("input_button.go", undefined, h)).toBe("Run");
    expect(rowValue("switch.a", undefined, h)).toBe("–");
    expect(rowValue("switch.a", entity("switch.a", "on"), h)).toBe("on");
    const f = hassOf([], { formatEntityState: (s) => s.state.toUpperCase() });
    expect(rowValue("switch.a", entity("switch.a", "on"), f)).toBe("ON");
  });
});
