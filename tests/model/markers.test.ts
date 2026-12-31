import { describe, expect, it } from "vitest";
import type { Hass, HassEntity } from "../../src/core/hass.ts";
import {
  normItem,
  type ApplianceItem,
  type ClimateItem,
  type Item,
  type MotionItem,
  type Tab,
} from "../../src/config/card.ts";
import {
  appIds,
  applianceView,
  climateWindow,
  deviceUses,
  itemName,
  latestOf,
  motionId,
  motionWindow,
  sinceText,
  stateText,
  toggleService,
} from "../../src/model/markers.ts";

function entity(
  id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  lastChanged = "2026-01-10T08:00:00Z",
): HassEntity {
  return { entity_id: id, state, attributes, last_changed: lastChanged, last_updated: lastChanged };
}

function hassOf(entities: HassEntity[], more: Partial<Hass> = {}): Hass {
  return {
    states: Object.fromEntries(entities.map((e) => [e.entity_id, e])),
    callService: () => undefined,
    ...more,
  };
}

function item(raw: Record<string, unknown>): Item {
  const it = normItem({ at: [0.5, 0.5], ...raw }, "home");
  if (!it) throw new Error("no item");
  return it;
}

function appliance(raw: Record<string, unknown> = {}): ApplianceItem {
  const it = item({ type: "appliance", entity: "sensor.washer_state", ...raw });
  if (it.type !== "appliance") throw new Error("not an appliance");
  return it;
}

function climate(raw: Record<string, unknown>): ClimateItem {
  const it = item({ type: "climate", ...raw });
  if (it.type !== "climate") throw new Error("not a climate");
  return it;
}

function motion(raw: Record<string, unknown>): MotionItem {
  const it = item({ type: "motion", ...raw });
  if (it.type !== "motion") throw new Error("not a motion sensor");
  return it;
}

const NOW = Date.parse("2026-01-10T12:00:00Z");

describe("appIds", () => {
  it("takes the machine's entities from the YAML, else its own entity", () => {
    expect(appIds(appliance())).toEqual({ state: "sensor.washer_state", job: null, done: null });
    expect(
      appIds(
        appliance({
          entities: {
            machine_state: "sensor.m",
            job_state: "sensor.j",
            completion_time: "sensor.c",
          },
        }),
      ),
    ).toEqual({ state: "sensor.m", job: "sensor.j", done: "sensor.c" });
  });
});

describe("stateText", () => {
  it("words the state as the frontend does, or gives it as it is", () => {
    const st = entity("sensor.x", "run");
    expect(stateText(hassOf([]), st)).toBe("run");
    expect(stateText(hassOf([], { formatEntityState: (s) => `<${s.state}>` }), st)).toBe("<run>");
    expect(stateText(hassOf([]), undefined)).toBe("");
  });
});

describe("applianceView", () => {
  const ents = { machine_state: "sensor.m", job_state: "sensor.j", completion_time: "sensor.c" };
  const view = (states: HassEntity[], raw: Record<string, unknown> = {}, now = NOW) =>
    applianceView(appliance({ entities: ents, ...raw }), hassOf(states), now);
  const at = (min: number): string => new Date(NOW + min * 60000).toISOString();

  it("reads its own entity alone", () => {
    const h = hassOf([entity("sensor.washer_state", "run")]);
    expect(applianceView(appliance(), h, NOW)).toMatchObject({ value: "Running", phase: "" });
  });

  it("is unavailable without a state", () => {
    expect(view([])).toMatchObject({ value: "Unavailable", down: true, running: false });
    expect(view([entity("sensor.m", "unavailable")]).down).toBe(true);
  });

  it("counts down while it runs, and says when it is ready", () => {
    const long = view([
      entity("sensor.m", "run"),
      entity("sensor.j", "rinse"),
      entity("sensor.c", at(75)),
    ]);
    expect(long).toMatchObject({ value: "1:15", phase: "rinse", running: true });
    expect(long.ready).toMatch(/^Ready /);
    expect(view([entity("sensor.m", "run"), entity("sensor.c", at(9))]).value).toBe("9 min");
    expect(view([entity("sensor.m", "run"), entity("sensor.c", at(-5))]).value).toBe("Running");
    expect(view([entity("sensor.m", "run")])).toMatchObject({ value: "Running", ready: "" });
  });

  it("is paused, done for three hours after its job finished, else off", () => {
    expect(view([entity("sensor.m", "pause"), entity("sensor.j", "spin")])).toMatchObject({
      value: "Paused",
      phase: "spin",
      running: true,
    });
    const done = [entity("sensor.m", "off"), entity("sensor.j", "finished")];
    expect(view([...done, entity("sensor.c", at(-60))])).toMatchObject({
      value: "Done",
      done: true,
    });
    expect(view([...done, entity("sensor.c", at(-200))]).value).toBe("Off");
    expect(view([...done]).value).toBe("Off");
    expect(view([entity("sensor.m", "off")], { name: "Washer" }).phase).toBe("Washer");
  });

  it("reads the states the YAML gives for running and paused", () => {
    const states = { run: ["washing"], pause: "hold" };
    expect(view([entity("sensor.m", "washing")], { states }).value).toBe("Running");
    expect(view([entity("sensor.m", "hold")], { states }).value).toBe("Paused");
    expect(view([entity("sensor.m", "run")], { states }).value).toBe("Off");
  });

  it("shows no phase once the job is done", () => {
    expect(view([entity("sensor.m", "run"), entity("sensor.j", "none")]).phase).toBe("");
  });
});

describe("deviceUses", () => {
  it("counts the things on the plan by device, each entity once", () => {
    const tabs: Tab[] = [
      {
        id: "a",
        name: "a",
        items: [
          item({ type: "light", entity: "light.a" }),
          item({ type: "light", entity: "light.a" }),
          item({ type: "entity", entity: "switch.b" }),
          item({ type: "entity", entity: "switch.c" }),
          item({ type: "warning_pins" }),
          item({ type: "climate", climate: [] }),
        ],
      },
    ];
    const h = hassOf([], {
      entities: { "light.a": { device_id: "d1" }, "switch.b": { device_id: "d1" }, "switch.c": {} },
    });
    expect([...deviceUses(tabs, h)]).toEqual([["d1", 2]]);
  });
});

describe("itemName", () => {
  const h = hassOf([entity("sensor.t", "20", { friendly_name: "Thermo" })], {
    entities: {
      "sensor.t": { device_id: "d1", area_id: null },
      "climate.k": { device_id: "d2" },
      "climate.l": { area_id: "lounge" },
      "climate.n": { area_id: "nameless" },
    },
    devices: { d1: { name: "Sensor", name_by_user: "My sensor" }, d2: { area_id: "kitchen" } },
    areas: { kitchen: { name: "Kitchen" }, lounge: { name: "Lounge" }, nameless: {} },
  });
  const one = (): number => 1;

  it("is the item's own name first", () => {
    expect(itemName(item({ entity: "sensor.t", name: "Mine" }), h, one)).toBe("Mine");
  });

  it("is nothing without an entity or Home Assistant", () => {
    expect(itemName(item({ type: "warning_pins" }), h, one)).toBe("");
    expect(itemName(item({ entity: "sensor.t" }), undefined, one)).toBe("");
  });

  it("is a climate's area, its device's or its own", () => {
    expect(itemName(climate({ climate: "climate.k" }), h, one)).toBe("Kitchen");
    expect(itemName(climate({ climate: "climate.l" }), h, one)).toBe("Lounge");
    expect(itemName(climate({ climate: "climate.n" }), h, one)).toBe("climate.n");
    expect(itemName(climate({ temperature: "sensor.t" }), h, one)).toBe("My sensor");
  });

  it("is its device's name, unless the device is behind several things", () => {
    expect(itemName(item({ entity: "sensor.t" }), h, one)).toBe("My sensor");
    expect(itemName(item({ entity: "sensor.t" }), h, () => 2)).toBe("Thermo");
    const bare = hassOf([], {
      entities: { "sensor.x": { device_id: "d3" } },
      devices: { d3: { name: "Plain" }, d4: {} },
    });
    expect(itemName(item({ entity: "sensor.x" }), bare, one)).toBe("Plain");
    const none = hassOf([], { entities: { "sensor.y": { device_id: "d4" } }, devices: { d4: {} } });
    expect(itemName(item({ entity: "sensor.y" }), none, one)).toBe("");
  });

  it("reads a motion sensor's, a humidity's or a floor's entity", () => {
    const m = motion({ sensors: ["binary_sensor.pir"] });
    expect(itemName(m, hassOf([]), one)).toBe("binary_sensor.pir");
    expect(itemName(climate({ humidity: "sensor.h" }), hassOf([]), one)).toBe("sensor.h");
  });
});

describe("sinceText", () => {
  const local = (d: number, h = 9): string => new Date(2026, 0, d, h, 5).toISOString();
  const now = new Date(2026, 0, 20, 12, 0).getTime();
  const en = { language: "en-GB", time_format: "24" };

  it("is nothing for what is unavailable, unknown or has no time", () => {
    expect(sinceText(undefined, en, now)).toBe("");
    expect(sinceText(entity("a.b", "unavailable", {}, local(20)), en, now)).toBe("");
    expect(sinceText(entity("a.b", "on", {}, "never"), en, now)).toBe("");
  });

  it("says the time today, yesterday, the weekday within a week, else the date", () => {
    expect(sinceText(entity("a.b", "on", {}, local(20)), en, now)).toBe("since 09:05");
    expect(sinceText(entity("a.b", "on", {}, local(19)), en, now)).toBe("since yesterday 09:05");
    expect(sinceText(entity("a.b", "on", {}, local(16)), en, now)).toBe("since Fri 09:05");
    expect(sinceText(entity("a.b", "on", {}, local(2)), en, now)).toBe("since 2 Jan");
  });

  it("follows the profile's clock", () => {
    const pm = entity("a.b", "on", {}, local(20, 15));
    expect(sinceText(pm, { language: "en-GB", time_format: "12" }, now)).toMatch(/03:05\s?pm/i);
    expect(sinceText(pm, { language: "en-GB" }, now)).toBe("since 15:05");
    expect(sinceText(pm, undefined, now)).toMatch(/^since /);
  });
});

describe("latestOf", () => {
  it("is the entity that changed last", () => {
    const h = hassOf([
      entity("a.x", "on", {}, "2026-01-01T00:00:00Z"),
      entity("a.y", "on", {}, "2026-01-02T00:00:00Z"),
    ]);
    expect(latestOf(["a.x", "a.y", "a.gone"], h)?.entity_id).toBe("a.y");
    expect(latestOf(["a.x"], undefined)).toBeUndefined();
  });
});

describe("toggleService", () => {
  const h = hassOf([entity("lock.door", "locked")]);

  it("switches what switches", () => {
    expect(toggleService("light.a", h)).toEqual({ domain: "light", service: "toggle" });
    expect(toggleService("switch.a", h)).toEqual({ domain: "homeassistant", service: "toggle" });
    expect(toggleService("media_player.a", h)).toEqual({
      domain: "media_player",
      service: "media_play_pause",
    });
  });

  it("locks and unlocks", () => {
    expect(toggleService("lock.door", h)?.service).toBe("unlock");
    expect(toggleService("lock.gate", undefined)?.service).toBe("lock");
  });

  it("runs scenes and scripts and presses buttons, and leaves the rest", () => {
    expect(toggleService("scene.a", h)).toEqual({ domain: "scene", service: "turn_on" });
    expect(toggleService("script.a", h)).toEqual({ domain: "script", service: "turn_on" });
    expect(toggleService("button.a", h)).toEqual({ domain: "button", service: "press" });
    expect(toggleService("input_button.a", h)).toEqual({
      domain: "input_button",
      service: "press",
    });
    expect(toggleService("sensor.a", h)).toBeNull();
  });
});

describe("climateWindow", () => {
  const h = hassOf([entity("climate.a", "heat", { friendly_name: "Floor A" })]);

  it("is one dial with its sensors, heating, history and device", () => {
    const w = climateWindow(
      climate({
        climate: "climate.a",
        humidity: "sensor.h",
        floor: "sensor.f",
        co2: "sensor.co2",
        signal: "sensor.sig",
        dew_point: "sensor.dew",
        picture: "/local/a.png",
        alerts: ["binary_sensor.alert"],
        blocks: [{ type: "text" }],
        heating: {
          air: "sensor.air",
          target: "number.t",
          state: { entity: "binary_sensor.on", is: "on" },
          limited: "binary_sensor.lim",
        },
      }),
      h,
      "Room",
    );
    expect(w.title).toBe("Floor A");
    expect(w.picture).toBe("/local/a.png");
    expect(w.signal).toBe("sensor.sig");
    expect(w.hero).toMatchObject({
      entity: "climate.a",
      temperature: "sensor.air",
      humidity: "sensor.h",
      floor: "sensor.f",
      co2: "sensor.co2",
      dew_point: "sensor.dew",
      limited: "binary_sensor.lim",
      alerts: ["binary_sensor.alert"],
    });
    expect(w.blocks).toEqual([
      {
        type: "history",
        entities: [
          { entity: "sensor.air", label: "Air", color: "#eef2f6" },
          { entity: "sensor.f", label: "Floor", color: "#ff9f6b" },
          { entity: "number.t", label: "Set to", step: true, color: "#8d99a8" },
          { entity: "sensor.h", label: "Humidity", color: "#5cc8ff" },
        ],
        shade: { entity: "binary_sensor.on", is: "on", label: "Heating" },
      },
      { type: "text" },
      { type: "device", entity: "climate.a", label: "All values" },
    ]);
  });

  it("is a tab for each climate entity, with each its own heating and blocks", () => {
    const w = climateWindow(
      climate({
        climate: ["climate.a", "climate.b"],
        co2: "sensor.co2",
        heating: [{ state: "binary_sensor.a_on" }, null],
        blocks: [[{ type: "one" }], [{ type: "two" }]],
        alerts: "binary_sensor.alert",
      }),
      h,
      "Room",
    );
    expect(w.title).toBe("Room");
    const tabs = w.tabs as Record<string, unknown>[];
    expect(tabs.map((t) => [t.key, t.title])).toEqual([
      ["0", "Floor A"],
      ["1", "climate.b"],
    ]);
    expect(tabs[0]?.hero).toMatchObject({ co2: "sensor.co2", heating: "binary_sensor.a_on" });
    expect(tabs[1]?.hero).toMatchObject({ co2: "sensor.co2", heating: null, alerts: [] });
    expect(tabs[0]?.blocks).toEqual([
      { type: "one" },
      { type: "device", entity: "climate.a", label: "All values" },
    ]);
    expect(tabs[1]?.blocks).toEqual([
      { type: "two" },
      { type: "device", entity: "climate.b", label: "All values" },
    ]);
  });

  it("is a sensor's temperature without a climate entity", () => {
    const one = climateWindow(climate({ temperature: "sensor.t" }), h, "Hall");
    expect(one.title).toBe("Hall");
    expect(one.blocks).toEqual([
      {
        type: "history",
        entities: [{ entity: "sensor.t", label: "Temperature", color: "#eef2f6" }],
        shade: null,
      },
      { type: "device", entity: "sensor.t", label: "All values" },
    ]);
    const two = climateWindow(
      climate({ temperature: ["sensor.t", "sensor.u"], co2: ["sensor.c1", "sensor.c2"] }),
      h,
      "",
    );
    expect(two.title).toBe("");
    expect((two.tabs as Record<string, unknown>[]).map((t) => t.hero)).toMatchObject([
      { co2: "sensor.c1", alerts: [] },
      { co2: "sensor.c2", alerts: [] },
    ]);
    const tabs = climateWindow(
      climate({ climate: ["climate.x", "climate.y"], heating: { state: "a.b" } }),
      hassOf([]),
      "",
    );
    expect(tabs.title).toBe("climate.x");
  });

  it("is titled by the name when it has nothing at all", () => {
    expect(climateWindow(climate({}), undefined, "Room").title).toBe("Room");
  });
});

describe("motionWindow", () => {
  const h = hassOf([entity("binary_sensor.occ", "on", { friendly_name: "Hall motion" })]);

  it("shows occupancy, each sensor, its automations, its blocks and its values", () => {
    const mo = motion({
      occupancy: "binary_sensor.occ",
      sensors: [
        { entity: "binary_sensor.pir", type: "pir" },
        { entity: "binary_sensor.mm", name: "Desk" },
      ],
      automation: ["automation.a", { entity: "automation.b" }, { name: "none" }, 5],
      blocks: { type: "text" },
      picture: "/local/m.png",
      icon: "mdi:motion",
    });
    expect(motionId(mo)).toBe("binary_sensor.occ");
    expect(motionWindow(mo, h, "")).toEqual({
      title: "Hall motion",
      picture: "/local/m.png",
      hero: {
        type: "presence",
        occupancy: "binary_sensor.occ",
        sensors: [
          { entity: "binary_sensor.pir", label: "PIR", kind: "pir" },
          { entity: "binary_sensor.mm", label: "Desk", kind: "motion" },
        ],
        icon: "mdi:motion",
      },
      blocks: [
        {
          type: "group",
          title: "Automations",
          items: [{ entity: "automation.a" }, { entity: "automation.b" }],
        },
        { type: "text" },
        { type: "device", entity: "binary_sensor.occ", label: "All values" },
      ],
    });
  });

  it("is its first sensor without occupancy, titled by its name or its entity", () => {
    const mo = motion({ sensors: ["binary_sensor.pir"], automation: "automation.a" });
    expect(motionId(mo)).toBe("binary_sensor.pir");
    const w = motionWindow(mo, undefined, "");
    expect(w.title).toBe("binary_sensor.pir");
    expect(w.hero).toMatchObject({ occupancy: null });
    expect(w.blocks).toMatchObject([{ title: "Automation" }, { type: "device" }]);
    expect(motionWindow(mo, h, "Named").title).toBe("Named");
    const alone = motion({ occupancy: "binary_sensor.occ" });
    expect(motionWindow(alone, h, "").blocks).toEqual([
      { type: "device", entity: "binary_sensor.occ", label: "All values" },
    ]);
    const gone: MotionItem = { ...mo, sensors: [] };
    expect(motionId(gone)).toBeUndefined();
    expect(motionWindow(gone, h, "").title).toBeUndefined();
  });
});
