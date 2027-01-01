import { describe, expect, it } from "vitest";
import {
  LINE_COLORS,
  TEMP_COLORS,
  heatSource,
  readBlock,
  readHero,
  readWindow,
  readWindows,
  type Block,
  type Hero,
} from "../../src/config/windows.ts";
import { BLOCK, CONDITION, HERO, WINDOW } from "../../src/config/house-schema.ts";
import type { KeysShape, Shape } from "../../src/config/schema.ts";
import type { Yaml } from "../../src/core/values.ts";

/** Whether a hero or block is of this type. */
function isOf<T extends string, U extends { readonly type: string }>(
  x: U,
  type: T,
): x is Extract<U, { readonly type: T }> {
  return x.type === type;
}

/** A hero of this type, failing the test when it is another. */
function hero<T extends Hero["type"]>(type: T, x: Yaml = {}): Extract<Hero, { readonly type: T }> {
  const h = readHero({ type, ...x });
  if (!isOf(h, type)) throw new Error(`not a ${type}`);
  return h;
}

/** A block of this type, failing the test when it is another. */
function block<T extends Block["type"]>(
  type: T,
  x: Yaml = {},
): Extract<Block, { readonly type: T }> {
  const b = readBlock({ type, ...x });
  if (!isOf(b, type)) throw new Error(`not a ${type}`);
  return b;
}

describe("a ventilation hero", () => {
  it("has its defaults", () => {
    expect(hero("hvac")).toEqual({
      type: "hvac",
      visibility: undefined,
      wall: false,
      outside: undefined,
      supply: undefined,
      extract: undefined,
      exhaust: undefined,
      inside: undefined,
      efficiency: undefined,
      efficiency_label: "heat kept",
      efficiency_precision: undefined,
      house: true,
      direction: undefined,
      default_direction: "through",
      directions: new Map(),
      level: null,
      temp_colors: TEMP_COLORS,
      icon: undefined,
      speeds: [],
      fans: [],
      modes: [],
      readings: [],
      stopped_if: undefined,
    });
    const wall = hero("wall");
    expect(wall.wall).toBe(true);
    expect(wall.efficiency_label).toBe("");
    expect(hero("hvac", { layout: "wall" }).wall).toBe(true);
  });

  it("reads what is written", () => {
    const x = hero("wall", {
      outside: "sensor.out",
      efficiency: "sensor.eff",
      efficiency_label: "sensor.mode",
      efficiency_precision: "1",
      house: false,
      direction: "select.dir",
      default_direction: "in",
      directions: { a: "out", b: { flow: "alternate", icon: "mdi:x" }, c: 5 },
      level: "select.speed",
      level_label: "Speed",
      level_manual: { entity: "number.manual" },
      temp_colors: [
        [0, "#000"],
        ["30", "#fff"],
      ],
      icon: false,
      speeds: ["sensor.rpm", { entity: "sensor.flow", label: "Flow", precision: 0 }, 7],
      fans: [{ name: "Left", rpm: "sensor.l" }, { name: 2 }, "sensor.x"],
      readings: [{ entity: "sensor.h", icon: "mdi:h" }, "sensor.c", "sensor.dropped"],
      modes: [
        { entity: "binary_sensor.defrost" },
        {
          entity: "switch.boost",
          state: ["on", "boost"],
          above: 50,
          below: "sensor.max",
          label: "Boost",
          value: "sensor.h",
          limit: 61,
          compare: "<",
          since: "sensor.since",
          remaining: "sensor.left",
          duration: 30,
          max: { odd: true },
          after_limit: true,
          detail: "Detail",
          bypass: 1,
        },
      ],
    });
    expect(x.efficiency_label).toBe("sensor.mode");
    expect(x.efficiency_precision).toBe(1);
    expect(x.house).toBe(false);
    expect(x.default_direction).toBe("in");
    expect([...x.directions]).toEqual([
      ["a", { flow: "out", icon: undefined }],
      ["b", { flow: "alternate", icon: "mdi:x" }],
      ["c", { flow: undefined, icon: undefined }],
    ]);
    expect(x.level).toEqual({
      entity: "select.speed",
      label: "Speed",
      icon: undefined,
      names: new Map(),
      speeds: [],
      manual: { option: "manual", entity: "number.manual", label: "Manual" },
      disabled_if: undefined,
    });
    expect(x.temp_colors).toEqual([
      [0, "#000"],
      [30, "#fff"],
    ]);
    expect(x.icon).toBe(false);
    expect(x.speeds).toEqual([
      { entity: "sensor.rpm", label: undefined, precision: undefined },
      { entity: "sensor.flow", label: "Flow", precision: 0 },
    ]);
    expect(x.fans).toEqual([
      { name: "Left", rpm: "sensor.l" },
      { name: "2", rpm: undefined },
    ]);
    expect(x.readings).toEqual([
      { entity: "sensor.h", label: "", icon: "mdi:h", precision: undefined },
      { entity: "sensor.c", label: "", icon: undefined, precision: undefined },
    ]);
    expect(x.modes[0]).toMatchObject({ state: "on", compare: ">", detail: "", bypass: false });
    expect(x.modes[1]).toMatchObject({
      state: ["on", "boost"],
      above: 50,
      below: "sensor.max",
      label: "Boost",
      limit: 61,
      compare: "<",
      remaining: "sensor.left",
      duration: 30,
      max: undefined,
      after_limit: true,
      bypass: true,
    });
    expect(hero("hvac", { level: "select.speed", speeds: ["sensor.s"] }).level?.speeds).toEqual([
      { entity: "sensor.s", label: undefined, precision: undefined },
    ]);
  });

  it("leaves out what is of the wrong kind", () => {
    const x = hero("hvac", {
      outside: 5,
      supply: "",
      icon: ["mdi:x"],
      temp_colors: [[0, "#000"]],
      directions: "in",
    });
    expect(x.outside).toBeUndefined();
    expect(x.supply).toBeUndefined();
    expect(x.icon).toBeUndefined();
    expect(x.temp_colors).toBe(TEMP_COLORS);
    expect(x.directions.size).toBe(0);
  });
});

describe("the other heroes", () => {
  it("a tank: its low level and texts", () => {
    expect(hero("tank")).toEqual({
      type: "tank",
      visibility: undefined,
      entity: undefined,
      label: "",
      low: 20,
      low_text: "",
      detail: undefined,
      detail_label: undefined,
      from: undefined,
      to: undefined,
      from_to_label: "",
    });
    expect(hero("tank", { label: "Salt", low: "30" })).toMatchObject({
      low: 30,
      low_text: "Salt",
    });
    expect(hero("tank", { label: "Salt", low_text: "Refill", low: "x" })).toMatchObject({
      low: 20,
      low_text: "Refill",
    });
  });

  it("a timer: its states, commands and buttons", () => {
    const t = hero("timer");
    expect(t).toMatchObject({
      running: ["run"],
      paused: ["pause"],
      commands: { start: "run", pause: "pause", stop: "stop" },
      buttons: null,
      phases: [],
      done_hours: 3,
    });
    expect(t.remote_off_text).toContain("Remote control is off");
    const u = hero("timer", {
      running: ["a", 1],
      paused: "p",
      commands: { start: "go", stop: 0 },
      buttons: { start: "button.start", stop: "button.stop" },
      phases: [{ name: "Wash", states: "wash" }, { states: ["x"] }, "Rinse"],
      done_hours: 1,
      remote_off_text: "Off",
    });
    expect(u).toMatchObject({
      running: ["a", "1"],
      paused: ["p"],
      commands: { start: "go", pause: "pause", stop: "0" },
      buttons: {
        start: "button.start",
        pause: undefined,
        stop: "button.stop",
        resume: "button.start",
      },
      phases: [{ name: "Wash", states: ["wash"] }],
      done_hours: 1,
      remote_off_text: "Off",
    });
    expect(hero("timer", { buttons: { resume: "button.on" } }).buttons?.resume).toBe("button.on");
  });

  it("a heating unit, with at most two circuits and the texts not given in their defaults", () => {
    const h = hero("heat_exchanger", { circuits: [{ name: "A" }, {}, {}], faults: [{}] });
    expect(h).toMatchObject({
      type: "heat_exchanger",
      circuits: [
        { name: "A", in_use_text: "In use", idle_text: "Idle", stopped_text: "Stopped" },
        { name: "", circulating_text: "Circulating", back_label: "Water back" },
      ],
      readings: [],
      faults: [],
    });
    expect(h).toHaveProperty("temp_colors.0", [15, "#5ca0ff"]);
  });

  it("a UPS, its limits as entities or numbers", () => {
    expect(hero("ups", { battery: "sensor.a", low_battery: 30 })).toMatchObject({
      type: "ups",
      battery: "sensor.a",
      low_battery: 30,
      readings: [],
      faults: [],
    });
  });

  it("a motion sensor, and the rooms of a heating system", () => {
    expect(hero("presence", { sensors: ["binary_sensor.a", { entity: 1, label: "B" }] })).toEqual({
      type: "presence",
      visibility: undefined,
      occupancy: undefined,
      icon: undefined,
      sensors: [
        { entity: "binary_sensor.a", label: undefined },
        { entity: undefined, label: "B" },
      ],
    });
    expect(hero("rooms", { entities: "climate.a", off_if: { entity: "x" } })).toEqual({
      type: "rooms",
      visibility: undefined,
      entities: [{ entity: "climate.a", label: undefined }],
      mode: undefined,
      off_text: "Off",
      off_if: { entity: "x" },
    });
  });

  it("a thermostat: its scales and where its heating comes from", () => {
    expect(hero("thermostat")).toMatchObject({
      comfort: [40, 60],
      co2_high: 1000,
      co2_very_high: 1400,
      min: undefined,
      max: undefined,
      state_text: "",
      temp_colors: TEMP_COLORS,
      alerts: [],
      heating: null,
      limited: null,
    });
    expect(
      hero("thermostat", {
        comfort: [35, "65"],
        co2_high: "900",
        min: 0,
        max: "25",
        alerts: [{ entity: "binary_sensor.err", level: "warning" }],
        heating: "binary_sensor.heat",
        limited: { entity: "sensor.mode", attribute: "state", is: ["a"] },
      }),
    ).toMatchObject({
      comfort: [35, 65],
      co2_high: 900,
      min: 0,
      max: 25,
      alerts: [{ entity: "binary_sensor.err", level: "warning", icon: undefined }],
      heating: { entity: "binary_sensor.heat", is: "on" },
      limited: { entity: "sensor.mode", attr: "state", is: ["a"] },
    });
    expect(hero("thermostat", { comfort: [1, 2, 3] }).comfort).toEqual([40, 60]);
  });

  it("a type the card does not build itself is kept as written", () => {
    expect(readHero({ type: "charger", car: 1 })).toEqual({
      type: "part",
      name: "charger",
      options: { type: "charger", car: 1 },
      visibility: undefined,
    });
    expect(readHero({})).toMatchObject({ type: "part", name: "undefined" });
  });
});

describe("where heating comes from", () => {
  it("is an entity, or an entity with the attribute and values that count", () => {
    expect(heatSource(undefined, "heating")).toBeNull();
    expect(heatSource("sensor.state", "heating")).toEqual({
      entity: "sensor.state",
      is: "heating",
    });
    expect(heatSource("binary_sensor.on", "heating")).toEqual({
      entity: "binary_sensor.on",
      is: "on",
    });
    expect(heatSource({ entity: "" }, "heating")).toBeNull();
    expect(heatSource({ entity: "binary_sensor.b", attribute: "" }, "x")).toEqual({
      entity: "binary_sensor.b",
      attr: null,
      is: "on",
    });
    expect(heatSource({ entity: "climate.a", attribute: "hvac_action" }, "heating")).toEqual({
      entity: "climate.a",
      attr: "hvac_action",
      is: "heating",
    });
  });
});

describe("a block", () => {
  it("has what every block has: a title, an icon, a fold and when it shows", () => {
    expect(block("list")).toEqual({
      type: "list",
      title: undefined,
      icon: undefined,
      collapse: false,
      visibility: undefined,
      items: [],
    });
    expect(block("list", { title: 2, icon: "mdi:x", collapse: true })).toMatchObject({
      title: "2",
      icon: "mdi:x",
      collapse: "closed",
    });
    expect(block("list", { collapse: "open" }).collapse).toBe("open");
  });

  it("takes its rows from items, else entities, only those with an entity", () => {
    const rows = [
      "sensor.a",
      { entity: "sensor.b", label: "B", icon: "mdi:b" },
      { label: "none" },
      { entity: 3 },
      7,
    ];
    expect(block("list", { entities: rows }).items).toEqual([
      { entity: "sensor.a", label: undefined, icon: undefined },
      { entity: "sensor.b", label: "B", icon: "mdi:b" },
    ]);
    expect(block("settings", { items: ["sensor.a"], entities: ["sensor.b"] })).toMatchObject({
      title: "Settings",
      items: [{ entity: "sensor.a" }],
    });
    expect(block("settings", { title: "Mine" }).title).toBe("Mine");
  });

  it("of tiles, lamps and buttons", () => {
    expect(
      block("tiles", {
        items: [
          { entity: "sensor.a", precision: 1, secondary: "sensor.b", secondary_label: "Since" },
        ],
      }).items,
    ).toEqual([
      {
        entity: "sensor.a",
        label: undefined,
        icon: undefined,
        precision: 1,
        secondary: "sensor.b",
        secondary_label: "Since",
        warn_if: undefined,
      },
    ]);
    expect(block("lamps", { room: "kitchen", items: ["light.a"] })).toMatchObject({
      room: "kitchen",
      items: [{ entity: "light.a" }],
    });
    expect(
      block("buttons", { items: ["button.a", { entity: "switch.b", protect: 1 }] }).items,
    ).toEqual([
      {
        entity: "button.a",
        label: undefined,
        icon: undefined,
        protect: false,
        disabled_if: undefined,
      },
      {
        entity: "switch.b",
        label: undefined,
        icon: undefined,
        protect: true,
        disabled_if: undefined,
      },
    ]);
  });

  it("of controls: their choices named, the quiet ones, and a group's conditions", () => {
    expect(block("options", { entity: "select.a" })).toMatchObject({
      entity: "select.a",
      as: undefined,
      options: new Map(),
      quiet: ["off", "none"],
    });
    expect(
      block("stepper", { as: "switch", options: { a: "A", b: 2, c: null }, quiet: "idle" }),
    ).toMatchObject({
      as: "switch",
      options: new Map([
        ["a", "A"],
        ["b", "2"],
      ]),
      quiet: ["idle"],
    });
    expect(block("switches", { items: ["switch.a"] }).items).toMatchObject([
      { entity: "switch.a", quiet: ["off", "none"] },
    ]);
    const lock = { entity: "lock.a", state: "locked" };
    expect(
      block("group", {
        disabled_if: lock,
        items: ["select.a", { entity: "select.b", disabled_if: [] }],
      }).items.map((x) => x.disabled_if),
    ).toEqual([lock, []]);
  });

  it("of levels: its label, choice set by hand and names", () => {
    expect(block("levels", { entity: "select.fan" })).toMatchObject({
      entity: "select.fan",
      label: "Level",
      manual: null,
      names: new Map(),
      speeds: [],
      stopped_if: undefined,
    });
    expect(
      block("levels", {
        label: "Fan",
        names: { low: "Low" },
        speeds: ["sensor.rpm"],
        manual: { entity: "number.m", option: "", label: "By hand" },
      }),
    ).toMatchObject({
      label: "Fan",
      names: new Map([["low", "Low"]]),
      speeds: [{ entity: "sensor.rpm" }],
      manual: { entity: "number.m", option: "", label: "By hand" },
    });
    expect(block("levels", { manual: { option: "m" } }).manual).toBeNull();
    expect(block("levels", { manual: false }).manual).toBeNull();
  });

  it("of a history: its lines in turn's colours, its hours and its shade", () => {
    const h = block("history", {
      entities: [{ label: "none" }, "sensor.a", { entity: "sensor.b", color: "#123", step: 1 }],
      periods: [0, "48", 168],
    });
    expect(h.entities).toEqual([
      {
        entity: "sensor.a",
        label: undefined,
        color: LINE_COLORS[0],
        step: false,
        dash: false,
        unit: undefined,
      },
      {
        entity: "sensor.b",
        label: undefined,
        color: "#123",
        step: true,
        dash: false,
        unit: undefined,
      },
    ]);
    expect(h.periods).toEqual([48, 168]);
    expect(h.hours).toBe(48);
    expect(h.shade).toBeNull();
    expect(block("history").hours).toBe(24);
    expect(block("history", { hours: 6, periods: [48] }).hours).toBe(6);
    const many = block("history", { entities: ["a.a", "a.b", "a.c", "a.d", "a.e", "a.f"] });
    expect(many.entities.map((x) => x.color)).toEqual([...LINE_COLORS, LINE_COLORS[0]]);
    expect(block("history", { shade: "binary_sensor.on" }).shade).toEqual({
      entity: "binary_sensor.on",
      is: ["on"],
      label: "Heating",
      color: "#f2b45c55",
      list: false,
    });
    expect(
      block("history", { shade: { entity: "switch.a", is: "off", label: "Off", list: true } })
        .shade,
    ).toMatchObject({ is: ["off"], label: "Off", list: true });
    expect(block("history", { shade: { entity: "climate.a" } }).shade?.is).toEqual(["heating"]);
  });

  it("of a device's values", () => {
    expect(block("device")).toMatchObject({
      entity: undefined,
      label: "All values",
      read_only: false,
    });
    expect(block("device", { entity: "sensor.a", read_only: "yes" }).read_only).toBe(false);
    expect(block("device", { read_only: true }).read_only).toBe(true);
  });

  it("of a type the card does not build itself is kept as written", () => {
    expect(readBlock({ type: "prices", entity: "sensor.p", title: "Prices" })).toEqual({
      type: "part",
      name: "prices",
      options: { type: "prices", entity: "sensor.p", title: "Prices" },
      title: "Prices",
      icon: undefined,
      collapse: false,
      visibility: undefined,
    });
  });
});

describe("a window", () => {
  it("has its status, hero, blocks, signal and tabs", () => {
    expect(readWindow(undefined)).toEqual({
      status: null,
      hero: null,
      blocks: [],
      title: undefined,
      picture: undefined,
      tabs: [],
    });
    const w = readWindow({
      title: "Washer",
      picture: "mdi:washing-machine",
      status: [{ entity: "sensor.a" }, "odd"],
      hero: { type: "tank" },
      blocks: [{ type: "list" }, "odd"],
      signal: "sensor.rssi",
    });
    expect(w.status).toEqual([{ entity: "sensor.a" }]);
    expect(w.hero?.type).toBe("tank");
    expect(w.blocks.map((b) => b.type)).toEqual(["list", "part"]);
    expect(w.signal).toEqual({ entity: "sensor.rssi", min: 0, max: 5, lost: undefined });
    expect(
      readWindow({ signal: { entity: "sensor.lqi", min: 10, max: "255", lost: "binary_sensor.l" } })
        .signal,
    ).toEqual({ entity: "sensor.lqi", min: 10, max: 255, lost: "binary_sensor.l" });
    expect(readWindow({ signal: "" }).signal).toBeUndefined();
    expect(readWindow({ status: "odd" }).status).toEqual([]);
  });

  it("knows its tabs by their key, else their car, else their number", () => {
    const w = readWindow({
      tabs: ["odd", { title: "One" }, { key: 7, car: 1 }, { car: "B", badge: "car" }],
    });
    expect(w.tabs.map((t) => [t.key, t.title, t.car, t.badge])).toEqual([
      ["0", "One", undefined, undefined],
      ["7", "", 1, undefined],
      ["B", "", "B", "car"],
    ]);
  });

  it("is each mapping of windows:, the charging window's cars' tabs known by number", () => {
    const cars = [{ name: "A" }, { name: "B" }];
    const tabs = [
      { car: null },
      { car: 1, key: "k" },
      { car: "1" },
      { car: "B" },
      { car: "C" },
      { car: true },
      { car: {} },
    ];
    const ws = readWindows({ ev: { tabs }, other: { tabs }, odd: "x" }, { window: "ev", cars });
    expect(Object.keys(ws)).toEqual(["ev", "other"]);
    expect(ws.ev?.tabs.map((t) => t.key)).toEqual(["0", "k", "1", "1", "-1", "-1", "-1"]);
    expect(ws.other?.tabs.map((t) => t.key)).toEqual([
      "0",
      "k",
      "1",
      "B",
      "C",
      "true",
      "[object Object]",
    ]);
    expect(readWindows(undefined)).toEqual({});
  });
});

describe("the keys read", () => {
  /** A value that notes every key read of it, and of what it holds, by its path. */
  function recorder(path: string, seen: Set<string>, given: Yaml = {}): Yaml {
    return new Proxy(
      {},
      {
        get(_t, k): unknown {
          if (typeof k !== "string" || k in Object.prototype) {
            const inherited: unknown = Reflect.get(Object.prototype, k);
            return inherited;
          }
          const p = path ? `${path}.${k}` : k;
          seen.add(p);
          if (Object.hasOwn(given, k)) return given[k];
          // an entity is a string, as a row without one is left out
          return k === "entity" ? "sensor.x" : recorder(p, seen);
        },
      },
    );
  }

  /** The keys of a shape, and of what its keys hold, by their path; conditions are not looked into. */
  function paths(shape: KeysShape, kind: string | null, path = ""): string[] {
    const own = { ...shape.keys, ...(kind ? shape.by?.shapes[kind]?.keys : {}) };
    return Object.entries(own).flatMap(([k, v]) => {
      const p = path ? `${path}.${k}` : k;
      return [p, ...inner(v, p)];
    });
  }

  function inner(v: Shape, p: string): string[] {
    if ("list" in v) return v.list === CONDITION ? [] : inner(v.list, p);
    if ("keys" in v) return v === CONDITION ? [] : paths(v, null, p);
    return [];
  }

  /** The keys read of a value of a kind, with `items:` given and without it. */
  function read(make: (x: Yaml) => unknown, kind: string): Set<string> {
    const seen = new Set<string>();
    make(recorder("", seen, { type: kind }));
    make(recorder("", seen, { type: kind, items: undefined }));
    return seen;
  }

  /** The kinds the card adds parts of its own for, and so never reads itself. */
  const PARTS = {
    heroes: ["charger", "car"],
    blocks: [
      "charger_session",
      "prices",
      "charge_mode",
      "charging_cost",
      "charger_settings",
      "charger_more",
      "car",
    ],
  };

  it("of every hero are the keys the schema has for it", () => {
    const kinds = Object.keys(HERO.by?.shapes ?? {});
    for (const kind of kinds) {
      const own = readHero({ type: kind }).type !== "part";
      expect(own, kind).toBe(!PARTS.heroes.includes(kind));
      if (!own) continue;
      expect([...read(readHero, kind)].sort(), kind).toEqual(
        [...new Set(paths(HERO, kind))].sort(),
      );
    }
  });

  it("of every block are the keys the schema has for it", () => {
    const kinds = Object.keys(BLOCK.by?.shapes ?? {});
    for (const kind of kinds) {
      const own = readBlock({ type: kind }).type !== "part";
      expect(own, kind).toBe(!PARTS.blocks.includes(kind));
      if (!own) continue;
      expect([...read(readBlock, kind)].sort(), kind).toEqual(
        [...new Set(paths(BLOCK, kind))].sort(),
      );
    }
  });

  it("of a window and its tabs are the keys the schema has for them", () => {
    const seen = new Set<string>();
    readWindow(recorder("", seen, { hero: undefined, blocks: undefined }));
    const pane = ["status", "hero", "blocks", "signal"];
    const expected = paths(WINDOW, null).filter((p) => !/^(tabs\.)?(status|hero|blocks)\./.test(p));
    const nested = /^(tabs\.)?(status|hero|blocks)\./;
    expect([...seen].filter((p) => !nested.test(p)).sort()).toEqual([...new Set(expected)].sort());
    expect(pane.every((k) => seen.has(k) && seen.has(`tabs.${k}`))).toBe(true);
  });
});
