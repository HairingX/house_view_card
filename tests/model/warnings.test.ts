import { describe, expect, it } from "vitest";
import type { EntityEntry, DeviceEntry, Hass, HassEntity } from "../../src/core/hass.ts";
import type { Yaml } from "../../src/core/values.ts";
import { normalize, type CardConfig, type WasteItem } from "../../src/config/card.ts";
import {
  excluded,
  levelOf,
  nextDue,
  pinGroups,
  referenced,
  roomWarnings,
  severity,
  shortNames,
  warnLevels,
  warnings,
  warningsChanged,
  type WarningContext,
  type WasteLevel,
} from "../../src/model/warnings.ts";

const NOW = Date.parse("2026-03-10T12:00:00Z");
const MIN = 60000;
const ago = (min: number): string => new Date(NOW - min * MIN).toISOString();

function ent(id: string, state: string, attributes: Yaml = {}, changed = ago(60)): HassEntity {
  return { entity_id: id, state, attributes, last_changed: changed, last_updated: changed };
}

function hass(
  states: HassEntity[],
  entities?: Record<string, EntityEntry>,
  devices?: Record<string, DeviceEntry>,
  extra: Partial<Hass> = {},
): Hass {
  return {
    states: Object.fromEntries(states.map((s) => [s.entity_id, s])),
    ...(entities ? { entities } : {}),
    ...(devices ? { devices } : {}),
    callService: () => undefined,
    ...extra,
  };
}

function config(raw: Yaml = {}): CardConfig {
  return normalize({ tabs: [{ id: "home", items: [] }], ...raw });
}

function context(h: Hass, cfg: CardConfig, over: Partial<WarningContext> = {}): WarningContext {
  return {
    hass: h,
    config: cfg,
    now: NOW,
    referenced: () => [],
    icon: (name) => `icon:${name}`,
    wasteState: () => ({ level: "later", waiting: [] }),
    seasonal: () => false,
    devUses: () => 1,
    itemName: (it) => `name of ${String(it.entity)}`,
    since: new Map(),
    due: [],
    ...over,
  };
}

const rules = (...r: Yaml[]): CardConfig => config({ warnings: { rules: r } });
const texts = (ctx: WarningContext): string[] => warnings(ctx).map((w) => w.text);

describe("referenced", () => {
  it("collects every entity id the configuration writes, besides prefixes, icons and ids", () => {
    const cfg = normalize({
      tabs: [
        {
          id: "home",
          items: [
            { type: "cover_room", id: "r1", scenes: ["scene.a_one"], open: "script.open_all" },
          ],
        },
      ],
      controls: [
        {
          targets: ["cover.left", "not an id"],
          actions: [{ items: [{ entity: "switch.pump" }] }, "odd"],
        },
      ],
      rooms: [{ id: "r1", items: [{ entity: "light.desk", at: [0.1, 0.1] }] }],
      windows: {
        w1: {
          blocks: [
            { entity: "sensor.one", prefix: "scene.prefix_", icon: "mdi:a.b", id: "x.y" },
            3,
          ],
        },
        w2: { entity: "sun.sun", other: "foo.bar_1" },
      },
    });
    expect(referenced(cfg, ["light.given"]).sort()).toEqual(
      [
        "cover.left",
        "light.desk",
        "light.given",
        "scene.a_one",
        "script.open_all",
        "sensor.one",
        "switch.pump",
      ].sort(),
    );
  });
});

describe("excluded", () => {
  const h = hass(
    [],
    {
      "sensor.hidden": { hidden: true },
      "sensor.labelled": { labels: ["skip"], device_id: "d0" },
      "sensor.devlabel": { device_id: "d1" },
      "sensor.zwave": { platform: "zwave" },
      "sensor.model": { device_id: "d2" },
      "sensor.plain": { device_id: "d3" },
      "sensor.nodev": { device_id: "gone" },
    },
    {
      d1: { labels: ["skip"] },
      d2: { model: "Brand X", model_id: "MX-2" },
      d3: {},
    },
  );
  it("leaves out what a source excludes", () => {
    expect(excluded(h, "sensor.listed", { exclude: ["sensor.listed"] })).toBe(true);
    expect(excluded(h, "sensor.hidden", {})).toBe(true);
    expect(excluded(h, "sensor.labelled", { exclude_label: "skip" })).toBe(true);
    expect(excluded(h, "sensor.devlabel", { exclude_label: "skip" })).toBe(true);
    expect(excluded(h, "sensor.devlabel", { exclude_label: "other" })).toBe(false);
    expect(excluded(h, "sensor.zwave", { exclude_integrations: ["zwave"] })).toBe(true);
    expect(excluded(h, "sensor.model", { exclude_models: ["mx-2"] })).toBe(true);
    expect(excluded(h, "sensor.model", { exclude_models: ["brand x"] })).toBe(true);
    expect(excluded(h, "sensor.plain", { exclude_models: ["mx"] })).toBe(false);
    expect(excluded(h, "sensor.nodev", { exclude_models: ["mx"] })).toBe(false);
    expect(excluded(hass([]), "sensor.unknown", { exclude_label: "skip" })).toBe(false);
  });
});

describe("shortNames", () => {
  it("drops the words every name starts with", () => {
    expect(shortNames(["Bin paper card", "Bin glass"])).toEqual(["paper card", "glass"]);
    expect(shortNames(["Front Bin rest", "front bin paper"])).toEqual(["rest", "paper"]);
    expect(shortNames(["Bin", "Bin"])).toEqual(["Bin", "Bin"]);
    expect(shortNames(["Only one"])).toEqual(["Only one"]);
    expect(shortNames(["A b", "C d"])).toEqual(["A b", "C d"]);
  });
});

describe("rules", () => {
  it("warns about an entity on by default, with its name, and ignores entities Home Assistant lacks", () => {
    const h = hass([
      ent("binary_sensor.leak", "on", { friendly_name: "Leak" }),
      ent("binary_sensor.dry", "off"),
    ]);
    const ctx = context(
      h,
      rules(
        { entity: "binary_sensor.leak" },
        { entity: "binary_sensor.dry" },
        { entity: "binary_sensor.none" },
        { name: "No entity" },
      ),
    );
    const [w] = warnings(ctx);
    expect(warnings(ctx)).toHaveLength(1);
    expect(w).toMatchObject({
      id: "binary_sensor.leak",
      text: "Leak",
      rank: 1000,
      crit: false,
      off: false,
      icon: "icon:warning",
    });
  });

  it("matches the states written, and anything but the states of not_state", () => {
    const h = hass([
      ent("sensor.mode", "fault"),
      ent("sensor.gone", "unavailable"),
      ent("sensor.ok", "ok"),
      ent("sensor.err", "error", { friendly_name: "Err" }),
    ]);
    const ctx = context(
      h,
      rules(
        { entity: "sensor.mode", state: ["fault", "alarm"], name: "Mode" },
        { entity: "sensor.gone", not_state: "ok" },
        { entity: "sensor.ok", not_state: ["ok"] },
        { entity: "sensor.err", not_state: "ok", icon: "mdi:x" },
      ),
    );
    expect(warnings(ctx).map((w) => [w.text, w.icon])).toEqual([
      ["Mode", "icon:warning"],
      ["Err", "mdi:x"],
    ]);
  });

  it("compares numbers below, above and between", () => {
    const h = hass([ent("sensor.t", "30"), ent("sensor.h", "50"), ent("sensor.x", "n/a")]);
    const cfg = rules(
      { entity: "sensor.t", above: 25, name: "Hot" },
      { entity: "sensor.t", below: 25, name: "Cold" },
      { entity: "sensor.h", above: 40, below: 60, name: "Band" },
      { entity: "sensor.x", below: 5, name: "Never" },
    );
    expect(texts(context(h, cfg))).toEqual(["Hot", "Band"]);
  });

  it("puts red first, then yellow, grey for information and unavailable, done last with its own icon", () => {
    const h = hass([
      ent("binary_sensor.a", "on"),
      ent("binary_sensor.b", "on"),
      ent("binary_sensor.c", "on"),
      ent("binary_sensor.d", "unavailable"),
      ent("binary_sensor.e", "on"),
      ent("input_boolean.e_done", "on"),
      ent("binary_sensor.f", "on"),
      ent("input_boolean.f_done", "off"),
      ent("binary_sensor.g", "on"),
      ent("input_boolean.g_done", "on"),
    ]);
    const cfg = rules(
      { entity: "binary_sensor.a", name: "Yellow" },
      { entity: "binary_sensor.b", name: "Red", critical: true },
      { entity: "binary_sensor.c", name: "Info", info: true, critical: true },
      { entity: "binary_sensor.d", name: "Down", state: "unavailable", critical: true },
      {
        entity: "binary_sensor.e",
        name: "Done",
        done: "input_boolean.e_done",
        done_icon: "mdi:ok",
        done_name: "Emptied",
        critical: true,
      },
      {
        entity: "binary_sensor.f",
        name: "Open",
        done: "input_boolean.f_done",
        tap_action: { action: "more-info" },
        window: "w",
      },
      { entity: "binary_sensor.g", name: "Done too", done: "input_boolean.g_done" },
    );
    const list = warnings(context(h, cfg));
    expect(list.map((w) => [w.text, w.crit, w.off, w.rank])).toEqual([
      ["Red", true, false, 1],
      ["Yellow", false, false, 1000],
      ["Open", false, false, 1005],
      ["Info", false, true, 2002],
      ["Down", true, true, 2003],
      ["Done ✓", false, true, 2504],
      ["Done too ✓", false, true, 2506],
    ]);
    expect(list.find((w) => w.text === "Done ✓")).toMatchObject({
      icon: "mdi:ok",
      label: "Emptied",
      doneState: true,
    });
    expect(list.find((w) => w.text === "Done too ✓")?.icon).toBe("icon:warning_done");
    expect(list.find((w) => w.text === "Open")).toMatchObject({
      tap_action: { action: "more-info" },
      window: "w",
      done: "input_boolean.f_done",
      doneState: false,
    });
  });

  it("says the states, or the names of all that match", () => {
    const states = [
      ent("sensor.bin_paper", "1", { friendly_name: "Bin paper" }),
      ent("sensor.bin_glass", "1", { friendly_name: "Bin glass" }),
      ent("sensor.bin_rest", "3", { friendly_name: "Bin rest" }),
    ];
    const entities = ["sensor.bin_paper", "sensor.bin_glass", "sensor.bin_rest"];
    const named = rules({ entities, state: "1", text: "names", name: "Bins tomorrow" });
    expect(texts(context(hass(states), named))).toEqual(["Bins tomorrow: paper, glass"]);
    const stated = rules({ entities, state: "1", text: "state", name: "Bins" });
    expect(texts(context(hass(states), stated))).toEqual(["Bins: 1, 1"]);
    const formatted = hass(states, undefined, undefined, {
      formatEntityState: (s) => `in ${s.state} day`,
    });
    expect(texts(context(formatted, stated))).toEqual(["Bins: in 1 day, in 1 day"]);
  });

  it("waits the minutes of for: from a state's last change, noting when it is due", () => {
    const h = hass([
      ent("binary_sensor.door", "on", {}, ago(3)),
      ent("binary_sensor.gate", "on", {}, ago(20)),
    ]);
    const ctx = context(
      h,
      rules(
        { entity: "binary_sensor.door", for: 5, name: "Door" },
        { entity: "binary_sensor.gate", for: "10", name: "Gate" },
      ),
    );
    expect(texts(ctx)).toEqual(["Gate"]);
    expect(ctx.due).toContain(NOW + 2 * MIN);
  });

  it("waits the minutes of for: from when a number first crossed its line, and starts again when it is back", () => {
    const since = new Map<string, number>();
    const cfg = rules({ entity: "sensor.co2", above: 1000, for: 10, name: "Air" });
    const high = hass([ent("sensor.co2", "1200")]);
    expect(texts(context(high, cfg, { since }))).toEqual([]);
    expect(since.get("0|sensor.co2")).toBe(NOW);
    expect(texts(context(high, cfg, { since, now: NOW + 11 * MIN }))).toEqual(["Air"]);
    expect(texts(context(hass([ent("sensor.co2", "800")]), cfg, { since }))).toEqual([]);
    expect(since.has("0|sensor.co2")).toBe(false);
  });
});

describe("bins", () => {
  const cfg = config({
    tabs: [
      {
        id: "home",
        items: [
          { type: "waste", at: [0.5, 0.5], red_from: "18:30", bins: [{ entity: "sensor.bin_a" }] },
        ],
      },
      {
        id: "road",
        items: [
          { type: "waste", at: [0.2, 0.2], red_from: "x", bins: [{ entity: "sensor.bin_b" }] },
        ],
      },
    ],
  });
  const state =
    (level: string): ((it: WasteItem) => WasteLevel) =>
    (it) => ({
      level,
      waiting:
        it.red_from === "x"
          ? [{ name: "Rest" }]
          : [{ entity: "sensor.bin_a", name: "Paper" }, { name: "Glass" }],
    });

  it("asks to put the bins out the day before, red from red_from", () => {
    const soon = context(hass([]), cfg, { wasteState: state("soon") });
    const list = warnings(soon);
    expect(list.map((w) => [w.text, w.crit, w.rank, w.id])).toEqual([
      ["Bins tomorrow: Paper, Glass", false, 999, "sensor.bin_a"],
      ["Bins tomorrow: Rest", false, 999, undefined],
    ]);
    const red = new Date(NOW);
    red.setHours(18, 30, 0, 0);
    const midnight = new Date(NOW);
    midnight.setHours(0, 0, 0, 0);
    expect(soon.due).toEqual([+red, +midnight]);
    expect(
      warnings(context(hass([]), cfg, { wasteState: state("now") })).map((w) => [
        w.crit,
        w.rank,
        w.icon,
      ]),
    ).toEqual([
      [true, -1, "icon:waste"],
      [true, -1, "icon:waste"],
    ]);
    expect(warnings(context(hass([]), cfg, { wasteState: state("later") }))).toEqual([]);
    expect(warnings(context(hass([]), cfg, { wasteState: state("done") }))).toEqual([]);
  });

  it("asks once for bins shown on two tabs", () => {
    const [home] = cfg.tabs;
    if (!home) throw new Error("no tab");
    const twice: CardConfig = { ...cfg, tabs: [home, home] };
    expect(warnings(context(hass([]), twice, { wasteState: state("soon") }))).toHaveLength(1);
  });
});

describe("placed", () => {
  const items = [
    { type: "climate", at: [0.1, 0.1], climate: "climate.hall", temperature: "sensor.hall_t" },
    {
      type: "motion",
      at: [0.2, 0.2],
      occupancy: "binary_sensor.hall_occ",
      sensors: [{ entity: "binary_sensor.hall_pir", type: "pir" }],
    },
    { type: "entity", entity: "sensor.lone", at: [0.3, 0.3] },
    { type: "entity", entity: "sensor.lone", at: [0.31, 0.3] },
    { type: "cover", at: [0.4, 0.4], top: "cover.top", bottom: "cover.bottom", name: "Blind" },
    { type: "cover_room", id: "room", at: [0.5, 0.5] },
    { type: "warning_pins" },
    { type: "camera", entity: "camera.yard", tile: { at: [0.6, 0.6] } },
    { type: "entity", entity: "sensor.season", at: [0.7, 0.7] },
    { type: "entity", entity: "sensor.pulled", at: [0.7, 0.7], hide_unavailable: true },
    { type: "entity", entity: "sensor.skipped", at: [0.7, 0.7] },
    { type: "entity", entity: "sensor.ruled", at: [0.7, 0.7] },
    { type: "entity", entity: "sensor.fresh", at: [0.7, 0.7] },
    { type: "entity", entity: "sensor.ok", at: [0.7, 0.7] },
  ];
  const down = (id: string, min = 30): HassEntity => ent(id, "unavailable", {}, ago(min));
  const states = [
    down("climate.hall"),
    down("sensor.hall_t"),
    down("binary_sensor.hall_occ"),
    down("binary_sensor.hall_pir"),
    down("sensor.lone"),
    down("cover.top"),
    down("cover.bottom"),
    down("sensor.season"),
    down("sensor.pulled"),
    down("sensor.skipped"),
    down("sensor.ruled"),
    down("sensor.fresh", 2),
    ent("sensor.ok", "1"),
    ent("sensor.hall_extra", "1"),
    ent("sensor.motion_battery", "unavailable"),
  ];
  const entities: Record<string, EntityEntry> = {
    "climate.hall": { device_id: "thermo" },
    "sensor.hall_t": { device_id: "probe" },
    "binary_sensor.hall_occ": { device_id: "motion" },
    "binary_sensor.hall_pir": { device_id: "motion" },
    "sensor.motion_battery": { device_id: "motion", entity_category: "diagnostic" },
    "cover.top": { device_id: "blind" },
    "cover.bottom": { device_id: "blind" },
    "sensor.hall_extra": { device_id: "probe" },
    "sensor.skipped": { platform: "flaky" },
  };
  const devices: Record<string, DeviceEntry> = {
    thermo: { name: "Thermostat", name_by_user: "Hall thermostat" },
    probe: { name: "Probe" },
    motion: { name: "Motion sensor" },
    blind: { name: "Blind motor" },
  };
  const cfg = config({
    tabs: [{ id: "home", items }],
    warnings: {
      rules: [{ entity: "sensor.ruled" }],
      placed: { after_minutes: 10 },
      offline: { exclude_integrations: ["flaky"] },
    },
  });

  it("shows what does not answer where it is, one line per device, with how much of it is down", () => {
    const ctx = context(hass(states, entities, devices), cfg, {
      seasonal: (id) => id === "sensor.season",
      devUses: (d) => (d === "probe" ? 2 : 1),
    });
    const list = warnings(ctx).filter((w) => w.un);
    expect(list.map((w) => [w.text, w.at, w.id])).toEqual([
      ["name of undefined: Hall thermostat unavailable", [0.1, 0.1], "climate.hall"],
      ["name of undefined: Probe partly unavailable (1 of 2)", [0.1, 0.1], "sensor.hall_t"],
      ["Motion sensor unavailable", [0.2, 0.2], "binary_sensor.hall_occ"],
      ["sensor.lone unavailable", [0.3, 0.3], "sensor.lone"],
      ["Blind unavailable", [0.4, 0.4], "cover.top"],
    ]);
    expect(
      list.every((w) => w.off && !w.crit && w.rank === 19000 && w.icon === "icon:offline"),
    ).toBe(true);
    expect(ctx.due).toContain(NOW + 8 * MIN);
  });

  it("names a shared device's thing, and a lone device by its own name", () => {
    const one = config({
      tabs: [
        {
          id: "home",
          items: [
            { type: "entity", entity: "sensor.hall_t", at: [0.1, 0.1] },
            { type: "entity", entity: "climate.hall", at: [0.2, 0.1] },
          ],
        },
      ],
      warnings: { placed: true },
    });
    const ctx = context(hass(states, entities, devices), one, {
      devUses: (d) => (d === "probe" ? 2 : 1),
    });
    expect(texts(ctx)).toEqual([
      "name of sensor.hall_t partly unavailable (1 of 2)",
      "Hall thermostat unavailable",
    ]);
  });

  it("counts a device with key entities as down only when they all are", () => {
    const cfgKeys = config({
      tabs: [
        {
          id: "home",
          items: [
            { type: "entity", entity: "sensor.hall_t", at: [0.1, 0.1] },
            { type: "entity", entity: "sensor.hall_extra", at: [0.2, 0.1] },
          ],
        },
      ],
      warnings: { placed: true, key_entities: ["sensor.hall_t", "sensor.nowhere"] },
    });
    // Each thing on the plan says so: the key entity is down for both.
    expect(texts(context(hass(states, entities, devices), cfgKeys))).toEqual([
      "Probe unavailable",
      "Probe unavailable",
    ]);
    const keyUp = hass(
      [
        ...states.filter((s) => s.entity_id !== "sensor.hall_t"),
        ent("sensor.hall_t", "20"),
        down("sensor.hall_extra"),
      ],
      entities,
      devices,
    );
    const cfgBoth = config({
      tabs: [
        { id: "home", items: [{ type: "entity", entity: "sensor.hall_extra", at: [0.2, 0.1] }] },
      ],
      warnings: { placed: true, key_entities: ["sensor.hall_t"] },
    });
    expect(texts(context(keyUp, cfgBoth))).toEqual([]);
    expect(texts(context(hass(states, entities, devices), cfgBoth))).toEqual(["Probe unavailable"]);
  });

  it("names each device of a thing with two", () => {
    const two = config({
      tabs: [
        {
          id: "home",
          items: [
            {
              type: "motion",
              at: [0.2, 0.2],
              occupancy: "binary_sensor.hall_occ",
              sensors: [{ entity: "sensor.hall_t", type: "pir" }],
            },
          ],
        },
      ],
      warnings: { placed: true },
    });
    expect(texts(context(hass(states, entities, devices), two))).toEqual([
      "Motion sensor unavailable",
      "Probe partly unavailable (1 of 2)",
    ]);
  });

  it("says unavailable for a device with no entity left in Home Assistant's list", () => {
    const cfgOne = config({
      tabs: [{ id: "home", items: [{ type: "entity", entity: "sensor.lone", at: [0.1, 0.1] }] }],
      warnings: { placed: true },
    });
    expect(
      texts(
        context(
          hass(
            [down("sensor.lone")],
            { "sensor.lone": { device_id: "probe" } },
            { probe: { name: "Probe" } },
          ),
          cfgOne,
        ),
      ),
    ).toEqual(["Probe unavailable"]);
    expect(
      texts(context(hass([down("sensor.lone")], undefined, { probe: { name: "Probe" } }), cfgOne)),
    ).toEqual(["sensor.lone unavailable"]);
    expect(
      texts(
        context(hass([down("sensor.lone")], undefined, { "sensor.lone": { name: "Odd" } }), cfgOne),
      ),
    ).toEqual(["Odd unavailable"]);
  });
});

describe("offline", () => {
  const states = [
    ent("sensor.a1", "unavailable", { friendly_name: "A one" }, ago(30)),
    ent("sensor.a2", "unavailable", {}, ago(30)),
    ent("sensor.b1", "unavailable", {}, ago(30)),
    ent("sensor.b2", "1"),
    ent("sensor.c1", "unavailable", {}, ago(3)),
    ent("sensor.lone", "unavailable", { friendly_name: "Lone" }, ago(30)),
    ent("sensor.hidden", "unavailable", {}, ago(30)),
    ent("sensor.diag", "unavailable", {}, ago(30)),
    ent("sensor.ruled", "unavailable", {}, ago(30)),
    ent("sensor.ruled_sibling", "unavailable", {}, ago(30)),
    ent("sensor.excl", "unavailable", {}, ago(30)),
    ent("sensor.season", "unavailable", {}, ago(30)),
    ent("sensor.k1", "unavailable", {}, ago(30)),
    ent("sensor.k2", "1"),
  ];
  const entities: Record<string, EntityEntry> = {
    "sensor.a1": { device_id: "a" },
    "sensor.a2": { device_id: "a" },
    "sensor.b1": { device_id: "b" },
    "sensor.b2": { device_id: "b" },
    "sensor.c1": { device_id: "c" },
    "sensor.lone": {},
    "sensor.hidden": { hidden: true },
    "sensor.diag": { entity_category: "diagnostic" },
    "sensor.ruled": { device_id: "r" },
    "sensor.ruled_sibling": { device_id: "r" },
    "sensor.excl": {},
    "sensor.season": {},
    "sensor.k1": { device_id: "k" },
    "sensor.k2": { device_id: "k" },
    "sensor.no_state": {},
  };
  const devices: Record<string, DeviceEntry> = {
    a: { name: "Alpha", name_by_user: "" },
    k: { name: "Kappa" },
  };

  it("lists a device whose every entity has been unavailable a while, by its name", () => {
    const cfg = config({
      warnings: {
        rules: [{ entity: "sensor.ruled", state: "x" }],
        offline: { after_minutes: 10, exclude: ["sensor.excl"], at: [0.9, 0.9] },
        key_entities: ["sensor.k1"],
      },
    });
    const ctx = context(hass(states, entities, devices), cfg, {
      seasonal: (id) => id === "sensor.season",
    });
    const list = warnings(ctx);
    expect(list.map((w) => [w.text, w.id, w.at])).toEqual([
      ["Alpha unavailable", "sensor.a1", [0.9, 0.9]],
      ["Lone unavailable", "sensor.lone", [0.9, 0.9]],
      ["Kappa unavailable", "sensor.k1", [0.9, 0.9]],
    ]);
    expect(list.every((w) => w.rank === 20000 && w.un && w.off)).toBe(true);
    expect(ctx.due).toEqual([NOW + 7 * MIN]);
  });

  it("needs the registry", () => {
    expect(warnings(context(hass(states), config({ warnings: { offline: true } })))).toEqual([]);
  });
});

describe("batteries", () => {
  const states = [
    ent("sensor.door_battery", "5", {
      device_class: "battery",
      friendly_name: "Door Battery Level",
    }),
    ent("sensor.lock_battery", "15", { device_class: "battery", friendly_name: "Lock battery" }),
    ent("sensor.fine_battery", "80", { device_class: "battery" }),
    ent("sensor.odd_battery", "unknown", { device_class: "battery" }),
    ent("binary_sensor.remote_battery", "on", {
      device_class: "battery",
      friendly_name: "Remote battery low",
    }),
    ent("binary_sensor.ok_battery", "off", { device_class: "battery" }),
    ent("input_number.battery", "1", { device_class: "battery" }),
    ent("sensor.ruled_battery", "1", { device_class: "battery" }),
    ent("sensor.excl_battery", "1", { device_class: "battery" }),
    ent("sensor.temperature", "1"),
  ];
  it("warns about low batteries, red below half the threshold", () => {
    const cfg = config({
      warnings: {
        rules: [{ entity: "sensor.ruled_battery", state: "x" }],
        battery: { below: 20, exclude: ["sensor.excl_battery"], at: [0.1, 0.9] },
      },
    });
    expect(warnings(context(hass(states), cfg)).map((w) => [w.text, w.crit, w.rank, w.at])).toEqual(
      [
        ["Door 5%", true, 5005, [0.1, 0.9]],
        ["Remote battery low", false, 30000, [0.1, 0.9]],
        ["Lock 15%", false, 30015, [0.1, 0.9]],
      ],
    );
  });
});

describe("missing", () => {
  it("names what the configuration refers to and Home Assistant lacks", () => {
    const ctx = context(hass([ent("light.there", "on")]), config({ warnings: { missing: true } }), {
      referenced: () => ["light.there", "scene.not_made"],
    });
    expect(warnings(ctx)).toEqual([
      {
        id: "scene.not_made",
        rank: 25000,
        crit: false,
        off: true,
        icon: "icon:unknown_entity",
        text: "Unknown: scene.not_made",
      },
    ]);
  });
});

describe("a room's warnings, markers and pins", () => {
  const h = hass(
    [],
    {
      "sensor.in_area": { area_id: "kitchen" },
      "sensor.dev_area": { device_id: "d1" },
      "sensor.shown": {},
      "sensor.sibling": { device_id: "d2" },
      "sensor.elsewhere": { area_id: "hall", device_id: "d3" },
    },
    { d1: { area_id: "kitchen" }, d2: {} },
  );
  const w = (
    id: string | undefined,
    crit = false,
    off = false,
    at?: readonly [number, number],
  ) => ({ id, crit, off, rank: 0, icon: "i", text: id ?? "none", at });

  it("lists the room's warnings, red, then yellow, then grey", () => {
    const shownList = new Set(["sensor.shown", "sensor.d2_main"]);
    const hh = hass([], { ...h.entities, "sensor.d2_main": { device_id: "d2" } }, h.devices);
    const list = roomWarnings(
      hh,
      [
        w("sensor.in_area", false, true),
        w("sensor.dev_area"),
        w("sensor.shown", true),
        w("sensor.sibling"),
        w("sensor.elsewhere"),
        w(undefined),
        w("sensor.gone"),
      ],
      ["kitchen"],
      shownList,
    );
    expect(list.map((x) => x.id)).toEqual([
      "sensor.shown",
      "sensor.dev_area",
      "sensor.sibling",
      "sensor.in_area",
    ]);
    expect(roomWarnings(undefined, [w("sensor.in_area")], ["kitchen"], null)).toEqual([]);
    expect(severity(w("x", true))).toBe(0);
  });

  it("gives each entity and device the level of its worst warning", () => {
    const levels = warnLevels(h, [
      w("sensor.dev_area"),
      w("sensor.dev_area", true),
      w("sensor.in_area"),
      w("sensor.grey", false, true),
      w(undefined),
    ]);
    expect([...levels]).toEqual([
      ["sensor.dev_area", 2],
      ["d:d1", 2],
      ["sensor.in_area", 1],
    ]);
    expect(levelOf(h, levels, ["sensor.other", "sensor.in_area"])).toBe(1);
    expect(levelOf(hass([], { "sensor.x": { device_id: "d1" } }), levels, ["sensor.x"])).toBe(2);
    expect(levelOf(undefined, levels, ["sensor.none"])).toBe(0);
    expect(levelOf(h, new Map(), ["sensor.dev_area"])).toBe(0);
    expect(warnLevels(undefined, [w("sensor.a")])).toEqual(new Map([["sensor.a", 1]]));
  });

  it("puts the warnings at one place on one pin", () => {
    const pins = pinGroups([
      w("a", false, false, [0.1, 0.2]),
      w("b"),
      w("c", false, false, [0.10001, 0.2]),
      w("d", false, false, [0.5, 0.5]),
    ]);
    expect(pins.map((p) => [p.at, p.ws.map((x) => x.id)])).toEqual([
      [
        [0.1, 0.2],
        ["a", "c"],
      ],
      [[0.5, 0.5], ["d"]],
    ]);
  });
});

describe("when to work them out again", () => {
  const a = ent("sensor.a", "1");
  const bat = ent("sensor.bat", "50", { device_class: "battery" });
  const used = new Set(["sensor.used"]);
  it("only on a change that can matter", () => {
    const prev = { "sensor.a": a, "sensor.bat": bat, "sensor.used": a };
    expect(warningsChanged(prev, prev, used)).toBe(false);
    expect(warningsChanged({ ...prev, "sensor.a": ent("sensor.a", "2") }, prev, used)).toBe(false);
    expect(warningsChanged({ ...prev, "sensor.used": ent("sensor.used", "2") }, prev, used)).toBe(
      true,
    );
    expect(
      warningsChanged({ ...prev, "sensor.a": ent("sensor.a", "unavailable") }, prev, used),
    ).toBe(true);
    expect(
      warningsChanged(prev, { ...prev, "sensor.a": ent("sensor.a", "unavailable") }, used),
    ).toBe(true);
    expect(
      warningsChanged(
        { ...prev, "sensor.bat": ent("sensor.bat", "40", { device_class: "battery" }) },
        prev,
        used,
      ),
    ).toBe(true);
    expect(warningsChanged({ ...prev, "sensor.bat": ent("sensor.bat", "40") }, prev, used)).toBe(
      true,
    );
    expect(warningsChanged({ ...prev, "sensor.new": a }, prev, used)).toBe(true);
    expect(warningsChanged({ "sensor.bat": bat, "sensor.used": a }, prev, used)).toBe(true);
    expect(
      warningsChanged({ "sensor.x": a }, { "sensor.x": ent("sensor.x", "unavailable") }, used),
    ).toBe(true);
  });

  it("at the next moment something turns", () => {
    expect(nextDue([5, 20, 12], 10)).toBe(12);
    expect(nextDue([5], 10)).toBe(Infinity);
  });
});
