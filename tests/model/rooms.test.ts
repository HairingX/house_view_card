import { describe, expect, it } from "vitest";
import type { Point } from "../../src/core/values.ts";
import { normItem, normalize, type Item } from "../../src/config/card.ts";
import type { RoomPack } from "../../src/config/manifest.ts";
import {
  areaOf,
  edges,
  fit,
  grow,
  inRoom,
  itemIds,
  itemKey,
  labels,
  onWall,
  planPts,
  planToWorld,
  polyBox,
  polygon,
  recentScenes,
  roomAreas,
  roomExtra,
  roomName,
  roomPts,
  roomThings,
  roomToPlan,
  worldToRoom,
  xf,
} from "../../src/model/rooms.ts";
import { entity, fakeHass } from "../fixtures/hass.ts";

function item(raw: Record<string, unknown>): Item {
  const it = normItem(raw, "t");
  if (!it) throw new Error("not an item");
  return it;
}

const square: Point[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** A plan that is the house seen from straight above, x and y as they are, z adding nothing. */
const flat: RoomPack = {
  plan: [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
  ],
  room: [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 0, 1],
  ],
  floor: [
    [0, 0],
    [4, 0],
    [4, 3],
    [0, 3],
  ],
};

describe("edges", () => {
  it("pairs every point with the one before it, the first with the last", () => {
    expect(edges([1, 2, 3])).toEqual([
      [3, 1],
      [1, 2],
      [2, 3],
    ]);
  });

  it("pairs a point after a hole with itself", () => {
    const holey: number[] = [];
    holey[1] = 7;
    expect(edges(holey)).toEqual([undefined, [7, 7]]);
  });
});

describe("geometry", () => {
  it("boxes points", () => {
    expect(
      polyBox([
        [0.2, 0.5],
        [0.4, 0.1],
        [0.3, 0.9],
      ]),
    ).toEqual([0.2, 0.1, 0.4, 0.9]);
  });

  it("finds a point inside, near the outline, and outside", () => {
    expect(inRoom([0.5, 0.5], square)).toBe(true);
    expect(inRoom([1.003, 0.5], square)).toBe(true);
    expect(inRoom([1.1, 0.5], square)).toBe(false);
    expect(inRoom([1.1, 0.5], square, 0.2)).toBe(true);
  });

  it("measures a side of no length as one", () => {
    expect(
      inRoom(
        [0.001, 0],
        [
          [0, 0],
          [0, 0],
          [0, 0],
        ],
      ),
    ).toBe(true);
  });

  it("maps between the plan, the house and the room's picture", () => {
    expect(planToWorld(flat, [0.25, 0.5], 1)).toEqual([0.25, 0.5, 1]);
    expect(worldToRoom(flat, [2, 1, 0])).toEqual([2, 1]);
    expect(roomToPlan(flat, [2, 1], 0)).toEqual([2, 1]);
  });

  it("reads a missing projection as no number", () => {
    expect(planToWorld({}, [0, 0], 1).slice(0, 2)).toEqual([NaN, NaN]);
    expect(worldToRoom(flat, [])).toEqual([NaN, NaN]);
  });

  it("finds the nearest wall and its normal into the room", () => {
    const w = onWall(flat, [2, 0.5, 0]);
    expect(w?.p).toEqual([2, 0]);
    expect(w?.d).toBeCloseTo(0.5);
    expect(w?.n[1]).toBeGreaterThan(0);
    const back = onWall(flat, [2, 2.8, 0]);
    expect(back?.p).toEqual([2, 3]);
    expect(back?.n[1]).toBeLessThan(0);
  });

  it("turns the normal into the room for a floor drawn the other way round", () => {
    const cw: RoomPack = { ...flat, floor: [...(flat.floor ?? [])].reverse() };
    expect(onWall(cw, [2, 0.5, 0])?.n[1]).toBeGreaterThan(0);
  });

  it("keeps the nearer of two walls", () => {
    expect(onWall(flat, [0.3, 0.5, 0])?.p).toEqual([0, 0.5]);
  });

  it("finds no wall far away, or without a floor", () => {
    expect(onWall(flat, [2, 1.5, 0])).toBeNull();
    expect(onWall({}, [0, 0, 0])).toBeNull();
  });

  it("measures a wall of no length as one", () => {
    const dot: RoomPack = {
      floor: [
        [1, 1],
        [1, 1],
      ],
    };
    expect(onWall(dot, [1, 1.5, 0])?.n).toEqual([-0, 0]);
  });

  it("puts the outline at the top of the walls on screen, in the room and on the plan", () => {
    const wr = { x: 10, y: 20, width: 100, height: 50 };
    expect(roomPts(flat, wr)[1]).toEqual([410, 20]);
    expect(planPts(flat, wr)[2]).toEqual([410, 170]);
    expect(planPts({ ...flat, floor_z: 1 }, wr)[0]).toEqual([10, 20]);
    expect(roomPts({}, wr)).toEqual([]);
    expect(planPts({}, wr)).toEqual([]);
  });

  it("writes polygons, and grows them from their centre", () => {
    expect(
      polygon([
        [1, 2],
        [3.25, 4],
      ]),
    ).toBe("polygon(1.0px 2.0px, 3.3px 4.0px)");
    expect(
      grow([
        [0, 0],
        [2, 0],
      ]),
    ).toEqual([
      [-11, 0],
      [13, 0],
    ]);
  });

  it("fits the affine map that puts one outline onto another", () => {
    const to = square.map(([x, y]): Point => [2 * x + 5, 3 * y - 1]);
    const f = fit(square, to);
    expect(f.a).toBeCloseTo(2);
    expect(f.d).toBeCloseTo(3);
    expect(f.b).toBeCloseTo(0);
    expect(f.c).toBeCloseTo(0);
    expect(f.tx).toBeCloseTo(5);
    expect(f.ty).toBeCloseTo(-1);
    expect(xf(f, { x: 1, y: 1 })).toMatch(/^matrix\(/);
    expect(xf({ a: 1, b: 0, c: 0, d: 1, tx: 2, ty: 3 }, { x: 1, y: 1 })).toBe(
      "matrix(1, 0, 0, 1, 2, 3)",
    );
  });

  it("fits points in a line, and a shorter outline, without dividing by nothing", () => {
    expect(
      Number.isFinite(
        fit(
          [
            [0, 0],
            [0, 0],
          ],
          [
            [1, 1],
            [1, 1],
          ],
        ).tx,
      ),
    ).toBe(true);
    expect(fit(square, square.slice(0, 2)).a).toBeNaN();
  });
});

describe("items", () => {
  const cfg = normalize({
    tabs: [{ id: "t", name: "T", items: [] }],
    ev: { charger: { power: "sensor.ch_power" }, cars: [{ battery: "sensor.car_battery" }] },
  });
  const states = fakeHass({ "sensor.ch_power": "1", "sensor.car_battery": "50" }).states;

  it("keys an item by its first entity, or its id", () => {
    expect(itemKey(item({ type: "light", entity: "light.a", at: [0, 0] }))).toBe("light.a");
    expect(itemKey(item({ type: "climate", climate: "climate.a", at: [0, 0] }))).toBe("climate.a");
    expect(itemKey(item({ type: "cover_room", id: "living", name: "Living" }))).toBe("living");
    expect(itemKey({ ...item({ type: "cover_room", id: "x", name: "X" }), id: "" })).toBe("");
  });

  it("lists every entity an item shows", () => {
    const m = item({
      type: "motion",
      occupancy: "binary_sensor.o",
      sensors: ["binary_sensor.p"],
      at: [0, 0],
    });
    expect(itemIds(m, null, states)).toEqual(["binary_sensor.o", "binary_sensor.p"]);
  });

  it("brings everything the charger's and a car's windows show", () => {
    const charger = item({ type: "ev", show: "charger", at: [0, 0] });
    const car = item({ type: "ev", show: "car", car: 0, at: [0, 0] });
    expect(itemIds(charger, cfg.ev, states)).toEqual(["sensor.ch_power"]);
    expect(itemIds(car, cfg.ev, states)).toEqual(["sensor.car_battery"]);
    expect(itemIds(car, cfg.ev, undefined)).toEqual([]);
    expect(itemIds(car, null, states)).toEqual([]);
  });

  it("walks lists and mappings, and leaves out what is no entity of Home Assistant", () => {
    const ev = {
      ...cfg.ev,
      charger: { a: ["sensor.ch_power", "Not.an id", "sensor.gone", 3, null] },
    };
    const charger = item({ type: "ev", show: "charger", at: [0, 0] });
    expect(itemIds(charger, ev as typeof cfg.ev, states)).toEqual(["sensor.ch_power"]);
  });

  it("says what a room shows only under All", () => {
    const ui = cfg.ui;
    expect(roomExtra(undefined, ui)).toBe(false);
    expect(
      roomExtra(item({ type: "light", entity: "light.a", at: [0, 0], room_extra: 1 }), ui),
    ).toBe(true);
    expect(roomExtra(item({ type: "motion", occupancy: "binary_sensor.o", at: [0, 0] }), ui)).toBe(
      true,
    );
    expect(roomExtra(item({ type: "climate", climate: "climate.a", at: [0, 0] }), ui)).toBe(true);
    expect(roomExtra(item({ type: "light", entity: "light.a", at: [0, 0] }), ui)).toBe(false);
    const shown = normalize({
      tabs: [{ id: "t", name: "T", items: [] }],
      ui: { room_hide_motion: false, room_hide_climate: false },
    }).ui;
    expect(
      roomExtra(item({ type: "motion", occupancy: "binary_sensor.o", at: [0, 0] }), shown),
    ).toBe(false);
    expect(roomExtra(item({ type: "climate", climate: "climate.a", at: [0, 0] }), shown)).toBe(
      false,
    );
  });
});

describe("Home Assistant's registries", () => {
  const hass = fakeHass(
    {},
    {
      entities: {
        "light.a": { area_id: "kitchen", labels: ["x"], device_id: "d1" },
        "light.b": { area_id: null, device_id: "d1" },
        "light.c": { area_id: null, device_id: null },
      },
      devices: { d1: { area_id: "hall", labels: ["y"] } },
      areas: { kitchen: { name: "Kitchen" }, hall: { name: "Hall" } },
    },
  );

  it("finds an entity's area, its own or its device's", () => {
    expect(areaOf(hass, "light.a")).toBe("kitchen");
    expect(areaOf(hass, "light.b")).toBe("hall");
    expect(areaOf(hass, "light.c")).toBeUndefined();
    expect(areaOf(hass, "light.none")).toBeNull();
    expect(areaOf(undefined, "light.a")).toBeNull();
  });

  it("joins an entity's labels and its device's", () => {
    expect(labels(hass, "light.a")).toEqual(["x", "y"]);
    expect(labels(hass, "light.c")).toEqual([]);
    expect(labels(undefined, "light.a")).toEqual([]);
  });

  it("names a room by its areas, its name or its id", () => {
    expect(roomAreas({ area: "kitchen" })).toEqual(["kitchen"]);
    expect(roomAreas({})).toEqual([]);
    expect(roomName(hass, { id: "r", area: ["kitchen", "hall", "none"] })).toBe("Kitchen · Hall");
    expect(roomName(hass, { id: "r", name: "Den", area: "none" })).toBe("Den");
    expect(roomName(undefined, { id: "r" })).toBe("r");
    expect(roomName(undefined, {})).toBe("");
  });
});

describe("a room's things", () => {
  const hass = fakeHass(
    {
      "light.lamp": ["on", { friendly_name: "Lamp" }],
      "sensor.lamp_power": "3",
      "switch.plug": ["off", { friendly_name: "Plug" }],
      "sensor.loose": ["20", { friendly_name: "Loose" }],
      "fan.loose": ["off", { friendly_name: "A fan" }],
      "scene.b": ["2026-01-02T00:00:00Z", { friendly_name: "Bright" }],
      "script.a": ["off", { friendly_name: "All off", last_triggered: "2026-01-03T00:00:00Z" }],
      "scene.never": ["unknown", { friendly_name: "Calm" }],
      "update.fw": "off",
      "light.hidden": "on",
      "light.placed": "on",
      "sensor.placed_battery": "80",
      "light.other": "on",
      "input_boolean.guest": ["off", { friendly_name: "Guest" }],
      "sensor.nowhere": "1",
    },
    {
      entities: {
        "light.lamp": { device_id: "d1" },
        "sensor.lamp_power": { device_id: "d1" },
        "switch.plug": { device_id: "d2", area_id: "den" },
        "sensor.loose": { area_id: "den" },
        "fan.loose": { area_id: "den" },
        "scene.b": { area_id: "den" },
        "script.a": { area_id: "den" },
        "scene.never": { area_id: "den" },
        "update.fw": { area_id: "den" },
        "light.hidden": { area_id: "den", hidden: true },
        "light.placed": { area_id: "den", device_id: "d3" },
        "sensor.placed_battery": { device_id: "d3" },
        "light.other": { area_id: "hall" },
        "input_boolean.guest": { area_id: "den" },
        "sensor.nowhere": {},
        "light.nostate": { area_id: "den" },
        "sensor.diag": { area_id: "den", entity_category: "diagnostic" },
      },
      devices: {
        d1: { area_id: "den", name: "Lamp device", name_by_user: "Reading lamp" },
        d2: { area_id: "hall", name: null },
        d3: { area_id: "den" },
      },
    },
  );

  it("lists one row per device and the area's scenes, leaving out what the picture shows", () => {
    const t = roomThings(hass, ["den"], new Set(["light.placed"]), "Den");
    expect(t.name).toBe("Den");
    expect(t.scenes).toEqual(["script.a", "scene.b", "scene.never"]);
    expect(t.list).toEqual([
      { id: "light.lamp", n: 2, name: "Reading lamp" },
      { id: "switch.plug", n: 1, name: "Plug" },
      { id: "fan.loose", n: 1, name: "A fan" },
      { id: "sensor.loose", n: 1, name: "Loose" },
      { id: "input_boolean.guest", n: 1, name: "Guest" },
    ]);
  });

  it("names by the entity where the device has no name, and sorts the same rank by name", () => {
    const h = fakeHass(
      { "sensor.b": "1", "sensor.a": "1" },
      {
        entities: { "sensor.b": { area_id: "x", device_id: "d" }, "sensor.a": { area_id: "x" } },
        devices: { d: {} },
      },
    );
    expect(roomThings(h, ["x"], new Set(), "X").list.map((x) => x.name)).toEqual([
      "sensor.a",
      "sensor.b",
    ]);
    expect(roomThings(fakeHass(), ["x"], new Set(), "X")).toEqual({
      scenes: [],
      list: [],
      name: "X",
    });
  });

  it("puts the scene used last first, the ones never used after", () => {
    expect(recentScenes(hass, ["scene.never", "scene.b", "script.a", "scene.gone"])).toEqual([
      "script.a",
      "scene.b",
      "scene.never",
      "scene.gone",
    ]);
  });

  it("reads a state's time", () => {
    expect(entity("scene.x", "on").state).toBe("on");
  });
});
