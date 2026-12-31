import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalize, normItem } from "../../src/config/card.ts";
import { readWindow } from "../../src/config/windows.ts";

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const at = [0.5, 0.5];

describe("an item", () => {
  it("belongs to a room only when the room's own list holds it", () => {
    const item = { entity: "light.lamp", at, _room: "den" };
    expect(normItem(item, "t")?._room).toBeUndefined();
    const c = normalize({
      tabs: [{ id: "t", items: [item] }],
      rooms: [{ id: "hall", items: [item] }],
    });
    expect(c.tabs[0]?.items[0]?._room).toBeUndefined();
    expect(c.rooms[0]?.items[0]?._room).toBe("hall");
  });

  it("is an entity when it is a string, its type following from the domain", () => {
    expect(normItem("light.lamp", "t")).toBeNull();
    expect(normItem({ entity: "light.lamp", at }, "t")).toMatchObject({
      type: "light",
      entity: "light.lamp",
      tab: "t",
    });
    expect(normItem({ entity: "climate.room", at }, "t")).toMatchObject({
      type: "climate",
      climate: ["climate.room"],
    });
    expect(normItem({ entity: "sensor.power", at }, "t")).toMatchObject({ type: "entity" });
    expect(normItem({ top: "cover.top", bottom: "cover.bottom", at }, "t")).toMatchObject({
      type: "cover",
      kind: "tdbu",
      protect: false,
    });
  });

  it("is left out, and said, when it has neither type nor entity", () => {
    expect(normItem({ at }, "t")).toBeNull();
    expect(normItem(5, "t")).toBeNull();
    expect(warn).toHaveBeenCalledWith("house-view-card: tab t: item without type or entity", {});
  });

  it("keeps its fields of the right kind, and its lists as lists", () => {
    const it0 = normItem(
      {
        type: "entity",
        entity: "sensor.a",
        at,
        name: 5,
        compact_at: [0.1, 0.2],
        humidity: "sensor.h",
        bins: ["sensor.b", { entity: "sensor.c" }, 3],
        automation: "x",
      },
      "t",
    );
    expect(it0).toMatchObject({
      compact_at: [0.1, 0.2],
      humidity: ["sensor.h"],
      bins: [{ entity: "sensor.b" }, { entity: "sensor.c" }],
      automation: ["x"],
      sensors: [],
    });
    expect(it0 && "name" in it0).toBe(false);
  });

  it("is a set of warning pins without a place", () => {
    expect(normItem({ type: "warning_pins" }, "t")).toMatchObject({
      type: "warning_pins",
      tab: "t",
    });
  });

  it("needs a place for every kind that is drawn", () => {
    for (const type of [
      "climate",
      "waste",
      "ev",
      "appliance",
      "motion",
      "light",
      "entity",
      "cover",
    ])
      expect(normItem({ type, entity: "sensor.a" }, "t")).toBeNull();
    expect(normItem({ type: "thing" }, "t")).toBeNull();
    expect(normItem({ type: "thing", at }, "t")).toBeNull();
    expect(warn).toHaveBeenLastCalledWith("house-view-card: tab t: unknown item type thing", {
      type: "thing",
      at,
    });
  });

  it("reads a climate's thermostats as it gives them", () => {
    expect(
      normItem({ type: "climate", climate: ["climate.a", "climate.b"], at }, "t"),
    ).toMatchObject({
      climate: ["climate.a", "climate.b"],
    });
    expect(normItem({ type: "climate", temperature: "sensor.t", at }, "t")).toMatchObject({
      climate: [],
    });
  });

  it("names a room's curtains chip after its id unless named", () => {
    expect(normItem({ type: "cover_room", id: "kitchen" }, "t")).toMatchObject({
      id: "kitchen",
      name: "kitchen",
    });
    expect(normItem({ type: "cover_room", id: "kitchen", name: "Kitchen" }, "t")).toMatchObject({
      name: "Kitchen",
    });
    expect(normItem({ type: "cover_room" }, "t")).toBeNull();
  });

  it("is a camera with an entity and a place, or a tile's place", () => {
    expect(normItem({ type: "camera", entity: "camera.door", tile: { at } }, "t")).toMatchObject({
      entity: "camera.door",
    });
    expect(normItem({ type: "camera", entity: "camera.door" }, "t")).toBeNull();
    expect(normItem({ type: "camera", at }, "t")).toBeNull();
  });

  it("is a bin chip with bins, red from five by default", () => {
    expect(normItem({ type: "waste", bins: ["sensor.bin"], at }, "t")).toMatchObject({
      red_from: "17:00",
    });
    expect(
      normItem({ type: "waste", bins: ["sensor.bin"], at, red_from: "18:00" }, "t"),
    ).toMatchObject({ red_from: "18:00" });
    expect(normItem({ type: "waste", at }, "t")).toBeNull();
  });

  it("shows the charger, or a car", () => {
    expect(normItem({ type: "ev", at }, "t")).toMatchObject({ show: "charger", car: 0 });
    expect(normItem({ type: "ev", at, show: "car", car: 1 }, "t")).toMatchObject({
      show: "car",
      car: 1,
    });
  });

  it("is a washer with its entity", () => {
    expect(normItem({ type: "appliance", entity: "sensor.washer", at }, "t")).toMatchObject({
      entity: "sensor.washer",
    });
    expect(normItem({ type: "appliance", at }, "t")).toBeNull();
  });

  it("is a motion sensor with its sensors, each of a known type", () => {
    expect(
      normItem(
        {
          type: "motion",
          at,
          sensors: [
            "binary_sensor.pir",
            { entity: "binary_sensor.mm", type: "mmwave", name: "Desk" },
            { name: "none" },
          ],
        },
        "t",
      ),
    ).toMatchObject({
      sensors: [
        { entity: "binary_sensor.pir", type: "motion" },
        { entity: "binary_sensor.mm", type: "mmwave", name: "Desk" },
      ],
    });
    expect(normItem({ type: "motion", at, occupancy: "binary_sensor.o" }, "t")).toMatchObject({
      sensors: [],
    });
    expect(normItem({ type: "motion", at }, "t")).toBeNull();
    expect(normItem({ type: "motion", at, motion: "binary_sensor.old" }, "t")).toBeNull();
    expect(
      normItem(
        { type: "motion", at, sensors: [{ entity: "binary_sensor.x", type: "radar" }] },
        "t",
      ),
    ).toBeNull();
    expect(warn).toHaveBeenLastCalledWith(
      "house-view-card: tab t: motion: sensor type radar is none of pir, mmwave, motion, presence",
      expect.anything(),
    );
  });

  it("is a curtain of its kind, a window or a garage door protected", () => {
    expect(normItem({ type: "cover", entity: "cover.a", at }, "t")).toMatchObject({
      kind: "roller",
      protect: false,
    });
    expect(normItem({ type: "cover", entity: "cover.a", at, kind: "garage" }, "t")).toMatchObject({
      protect: true,
    });
    expect(
      normItem({ type: "cover", entity: "cover.a", at, kind: "window", protect: false }, "t"),
    ).toMatchObject({ protect: false });
    expect(normItem({ type: "cover", top: "cover.top", at }, "t")).toBeNull();
  });
});

describe("the configuration", () => {
  it("needs a tab with an id", () => {
    expect(() => normalize({})).toThrow("No tabs configured");
    expect(() => normalize({ tabs: [{ name: "x" }, "x", { id: "" }] })).toThrow(
      "No tabs configured",
    );
  });

  it("names a tab or a room without an id, which it leaves out", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = normalize({
      tabs: [{ id: "home" }, { name: "Garden" }],
      rooms: [{ id: "den" }, { name: "Attic" }],
    });
    expect(c.tabs.map((t) => t.id)).toEqual(["home"]);
    expect(c.rooms.map((r) => r.id)).toEqual(["den"]);
    expect(warn).toHaveBeenCalledWith("house-view-card: tabs[1] has no id, so it is left out", {
      name: "Garden",
    });
    expect(warn).toHaveBeenCalledWith("house-view-card: rooms[1] has no id, so it is left out", {
      name: "Attic",
    });
    warn.mockRestore();
  });

  it("gives everything its defaults", () => {
    const c = normalize({ tabs: [{ id: "home" }] });
    expect(c.background).toEqual({
      night: "sun",
      lux_threshold: 10,
      lux_day: 100,
      night_brightness: 2.4,
      tdbu_delay: 1,
    });
    expect(c.ui).toEqual({
      fit: true,
      tabs: { display: "icon", collapse: "auto", position: "top-left" },
      warnings: { max: 5, collapse: "auto", width: 260, position: "top-right" },
      idle: { seconds: 300, camera_seconds: 600 },
      room_hide_motion: undefined,
      room_hide_climate: undefined,
      room_panel: "open",
      icons: {},
      debug_taps: false,
      device_first: [],
      show_position: false,
      hide_unavailable_label: null,
    });
    expect(c.tabs).toEqual([{ id: "home", name: "home", indicators: false, items: [] }]);
    expect(c.warnings).toEqual({
      rules: [],
      battery: false,
      offline: false,
      missing: false,
      placed: false,
      key_entities: [],
    });
    expect(c.windows).toEqual({});
    expect(c.controls).toEqual([]);
    expect(c.ev).toBeNull();
    expect(c.rooms).toEqual([]);
    expect(c.music).toBeNull();
  });

  it("keeps what is written, where it is of the right kind", () => {
    const c = normalize({
      manifest: "/local/old.json",
      background: {
        manifest: "/local/m.json",
        lux_entity: "sensor.lux",
        night: "binary_sensor.dark",
        lux_day: 50,
        crop: { min: [0, 0, 1, 1], max: [0, 0, 1], margin: 0.1, adaptive: false },
        extra: 1,
      },
      tabs: [
        {
          id: "home",
          name: "",
          icon: "mdi:home",
          indicators: true,
          items: [{ entity: "light.lamp", at }, { type: "nope" }],
        },
      ],
      ui: {
        fit: false,
        height: "500px",
        tabs: { display: "text", position: "bottom" },
        warnings: { width: "20em", position: "nowhere" },
        idle: { seconds: 60, tab: "home" },
        room_panel: "closed",
        icons: { washer: "mdi:washer" },
        hold_to_press: "lock",
        debug_taps: true,
        show_position: true,
        hide_unavailable_label: "Wall",
      },
      warnings: {
        rules: [{ entity: "binary_sensor.door" }, "x"],
        battery: true,
        offline: { after_minutes: "soon", exclude: ["sensor.x"], exclude_label: 5, extra: true },
        missing: 1,
        placed: { after_minutes: 5 },
        key_entities: "sensor.key",
      },
      windows: { washer: { title: "Washer" } },
      controls: [{ type: "history" }, 3],
      ev: {
        charger: { status: "sensor.status" },
        cars: [{ battery: "sensor.b" }, 1],
        prices: { entity: "sensor.price" },
        title: "",
        picture: "/local/car.png",
        window: "charging",
      },
      rooms: [
        {
          id: "kitchen",
          items: [
            "light.k",
            { entity: "sensor.t", room_at: [0.2, 0.3] },
            { entity: "sensor.u", at: [0.4, 0.5] },
            4,
          ],
        },
        { id: "" },
        "x",
      ],
    });
    expect(c.background).toEqual({
      night: "binary_sensor.dark",
      lux_threshold: 10,
      lux_day: 50,
      night_brightness: 2.4,
      tdbu_delay: 1,
      manifest: "/local/m.json",
      lux_entity: "sensor.lux",
      crop: { min: [0, 0, 1, 1], margin: 0.1, adaptive: false },
      extra: 1,
    });
    expect(c.tabs[0]).toMatchObject({
      name: "home",
      icon: "mdi:home",
      indicators: true,
      items: [{ type: "light", entity: "light.lamp" }],
    });
    expect(c.tabs[0]?.items).toHaveLength(1);
    expect(c.ui).toMatchObject({
      fit: false,
      height: "500px",
      tabs: { display: "text", collapse: "auto", position: "bottom" },
      warnings: { width: "20em", position: "top-right" },
      idle: { seconds: 60, camera_seconds: 600, tab: "home" },
      room_panel: "closed",
      icons: { washer: "mdi:washer" },
      hold_to_press: "lock",
      debug_taps: true,
      show_position: true,
      hide_unavailable_label: "Wall",
    });
    expect(c.warnings).toEqual({
      rules: [{ entity: "binary_sensor.door" }],
      battery: {
        below: 20,
        exclude_label: null,
        exclude_models: [],
        exclude_integrations: [],
        exclude: [],
      },
      offline: {
        after_minutes: 10,
        exclude_label: null,
        exclude_integrations: [],
        exclude: ["sensor.x"],
        extra: true,
      },
      missing: true,
      placed: { after_minutes: 5 },
      key_entities: ["sensor.key"],
    });
    expect(c.windows).toEqual({ washer: readWindow({ title: "Washer" }) });
    expect(c.controls).toEqual([{ type: "history" }]);
    expect(c.ev).toEqual({
      charger: { status: "sensor.status" },
      cars: [{ battery: "sensor.b" }],
      prices: { entity: "sensor.price" },
      title: null,
      picture: "/local/car.png",
      window: "charging",
    });
    expect(c.rooms).toHaveLength(1);
    expect(c.rooms[0]?.items.map((it) => [it.entity, it.at, it.tab, it._room])).toEqual([
      ["sensor.t", [0.2, 0.3], "room:kitchen", "kitchen"],
      ["sensor.u", [0.4, 0.5], "room:kitchen", "kitchen"],
    ]);
  });

  it("reads the manifest from the top when the background has none, and rules written as a list", () => {
    const c = normalize({
      manifest: "/local/m.json",
      tabs: [{ id: "a" }],
      warnings: [{ entity: "binary_sensor.door" }],
      ev: { charger: 1, prices: [], title: "Car" },
      ui: { warnings: { width: 300 } },
    });
    expect(c.background.manifest).toBe("/local/m.json");
    expect(c.warnings.rules).toEqual([{ entity: "binary_sensor.door" }]);
    expect(c.ev).toMatchObject({ charger: null, cars: [], prices: null, title: "Car" });
    expect(c.ev && "window" in c.ev).toBe(false);
    expect(c.ui.warnings.width).toBe(300);
  });

  it("leaves a crop out that is no mapping", () => {
    expect(
      normalize({ tabs: [{ id: "a" }], background: { crop: [0, 0, 1, 1] } }).background.crop,
    ).toBeUndefined();
    expect(normalize({ tabs: [{ id: "a" }], background: { crop: {} } }).background.crop).toEqual(
      {},
    );
  });

  it("keeps a crop's most that may show, of four numbers", () => {
    const c = normalize({
      tabs: [{ id: "a" }],
      background: { crop: { max: [0.1, 0, 0.9, 1], min: [0, 0, "1", 1] } },
    });
    expect(c.background.crop).toEqual({ max: [0.1, 0, 0.9, 1] });
  });
});
