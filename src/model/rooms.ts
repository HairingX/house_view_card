/**
 * Rooms: where a thing is in a room's own picture, how a room's picture maps onto the plan, and
 * what of a room's Home Assistant area the picture does not show.
 *
 * @packageDocumentation
 */

import { attr, domainOf, type Hass } from "../core/hass.ts";
import { list, nonEmpty, type Point, type Yaml } from "../core/values.ts";
import type { Ev, Item, Ui } from "../config/card.ts";
import type { RoomPack } from "../config/manifest.ts";

/** Entity domains a room never lists: of no use on a wall tablet. */
export const ROOM_SKIP: ReadonlySet<string> = new Set([
  "update",
  "event",
  "image",
  "tts",
  "stt",
  "wake_word",
  "conversation",
  "assist_satellite",
  "automation",
  "device_tracker",
  "person",
  "zone",
  "sun",
  "weather",
  "calendar",
  "todo",
  "notify",
  "ai_task",
]);

/** The order in which a device's main entity is picked, by domain. */
export const ROOM_RANK: readonly string[] = [
  "light",
  "switch",
  "fan",
  "cover",
  "climate",
  "media_player",
  "lock",
  "vacuum",
  "lawn_mower",
  "humidifier",
  "water_heater",
  "valve",
  "alarm_control_panel",
  "camera",
  "select",
  "number",
  "button",
  "sensor",
  "binary_sensor",
];

/** The nearest wall of a room's floor: how far, the nearest point on it, and its normal into the room. */
export interface Wall {
  readonly d: number;
  readonly p: Point;
  readonly n: Point;
}

/** An affine map of the screen: `x' = a x + c y + tx`, `y' = b x + d y + ty`. */
export interface Affine {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly tx: number;
  readonly ty: number;
}

/** A device of a room's area that has no place on the picture: its main entity and its name. */
export interface RoomThing {
  readonly id: string;
  /** How many entities of the device are listed under it. */
  readonly n: number;
  readonly name: string;
}

/** What a room's panel lists: the area's scenes and scripts, its devices not on the picture, its name. */
export interface RoomThings {
  readonly scenes: string[];
  readonly list: RoomThing[];
  readonly name: string;
}

/** A rectangle on screen. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

type Matrix = RoomPack["plan"];

/** The value at a place of a list, NaN when there is none. */
function at(v: readonly number[] | undefined, i: number): number {
  return v?.[i] ?? NaN;
}

function cell(m: Matrix, i: number, j: number): number {
  return at(m?.[i], j);
}

/** Every side of a polygon: each point with the one before it, the first with the last. */
export function edges<T>(pts: readonly T[]): [T, T][] {
  return pts.map((b, i) => [pts.at(i - 1) ?? b, b]);
}

function mean(pts: readonly Point[], i: 0 | 1): number {
  return pts.reduce((s, p) => s + p[i], 0) / pts.length;
}

/** The box around points: x0, y0, x1, y1. */
export function polyBox(pts: readonly Point[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * Whether a point is on a room's floor, or within `tol` of its outline: lamps on the walls, and a
 * marker that sits on a wall, belong to the room.
 */
export function inRoom(pt: Point, poly: readonly Point[], tol = 0.005): boolean {
  let inside = false;
  for (const [[xj, yj], [xi, yi]] of edges(poly)) {
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  if (inside) return true;
  for (const [[ax, ay], [bx, by]] of edges(poly)) {
    const dx = bx - ax;
    const dy = by - ay;
    const l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l));
    if (Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy) < tol) return true;
  }
  return false;
}

/**
 * A place on the plan back to the house, at height `z`: the plan is an orthographic view, so the
 * height picks the point.
 */
export function planToWorld(pack: RoomPack, pt: Point, z: number): [number, number, number] {
  const P = pack.plan;
  const a = cell(P, 0, 0);
  const b = cell(P, 0, 1);
  const e = cell(P, 1, 0);
  const f = cell(P, 1, 1);
  const u = pt[0] - cell(P, 0, 2) * z - cell(P, 0, 3);
  const v = pt[1] - cell(P, 1, 2) * z - cell(P, 1, 3);
  const det = a * f - b * e;
  return [(u * f - b * v) / det, (a * v - u * e) / det, z];
}

/** A point of the house in the room's own picture, through the room's camera. */
export function worldToRoom(pack: RoomPack, w: readonly number[]): [number, number] {
  const q = (i: number): number =>
    cell(pack.room, i, 0) * at(w, 0) +
    cell(pack.room, i, 1) * at(w, 1) +
    cell(pack.room, i, 2) * at(w, 2) +
    cell(pack.room, i, 3);
  return [q(0) / q(2), q(1) / q(2)];
}

/** A place in the room's own picture back to the plan, at height `z`: the room's camera turned round. */
export function roomToPlan(pack: RoomPack, [u, v]: Point, z: number): [number, number] {
  const R = pack.room;
  const row = (i: number): [number, number, number] => [
    cell(R, i, 0),
    cell(R, i, 1),
    cell(R, i, 2) * z + cell(R, i, 3),
  ];
  const [p0, p1, p2] = [row(0), row(1), row(2)];
  const a1 = p0[0] - u * p2[0];
  const b1 = p0[1] - u * p2[1];
  const c1 = u * p2[2] - p0[2];
  const a2 = p1[0] - v * p2[0];
  const b2 = p1[1] - v * p2[1];
  const c2 = v * p2[2] - p1[2];
  const det = a1 * b2 - b1 * a2;
  const x = (c1 * b2 - b1 * c2) / det;
  const y = (a1 * c2 - c1 * a2) / det;
  const P = pack.plan;
  return [
    cell(P, 0, 0) * x + cell(P, 0, 1) * y + cell(P, 0, 2) * z + cell(P, 0, 3),
    cell(P, 1, 0) * x + cell(P, 1, 1) * y + cell(P, 1, 2) * z + cell(P, 1, 3),
  ];
}

/** The wall of the room's floor nearest a point of the house, if one is nearer than `max` metres. */
export function onWall(pack: RoomPack, w: readonly number[], max = 1.2): Wall | null {
  const F = pack.floor;
  if (!F) return null;
  const wx = at(w, 0);
  const wy = at(w, 1);
  let best: Wall | null = null;
  for (const [[ax, ay], [bx, by]] of edges(F)) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(
      0,
      Math.min(1, ((wx - ax) * dx + (wy - ay) * dy) / (dx * dx + dy * dy || 1)),
    );
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d = Math.hypot(wx - px, wy - py);
    const l = Math.hypot(dx, dy) || 1;
    if (d < max && (!best || d < best.d)) best = { d, p: [px, py], n: [-dy / l, dx / l] };
  }
  if (!best) return null;
  const cx = mean(F, 0);
  const cy = mean(F, 1);
  if (best.n[0] * (cx - best.p[0]) + best.n[1] * (cy - best.p[1]) < 0) {
    best = { ...best, n: [-best.n[0], -best.n[1]] };
  }
  return best;
}

/** The height of the top of a room's walls, where its outline is the same in both pictures. */
function wallTop(pack: RoomPack): number {
  return (pack.floor_z ?? 0) + 2.84;
}

/** The room's outline at the top of its walls in the room's own picture, on screen. */
export function roomPts(pack: RoomPack, wr: Rect): Point[] {
  const z = wallTop(pack);
  return (pack.floor ?? []).map(([x, y]) => {
    const q = worldToRoom(pack, [x, y, z]);
    return [wr.x + q[0] * wr.width, wr.y + q[1] * wr.height];
  });
}

/** The same outline on the plan, through the plan's own camera, on screen. */
export function planPts(pack: RoomPack, wr: Rect): Point[] {
  const z = wallTop(pack);
  const P = pack.plan;
  const along = (i: number, x: number, y: number): number =>
    cell(P, i, 0) * x + cell(P, i, 1) * y + cell(P, i, 2) * z + cell(P, i, 3);
  return (pack.floor ?? []).map(([x, y]) => [
    wr.x + along(0, x, y) * wr.width,
    wr.y + along(1, x, y) * wr.height,
  ]);
}

/** A CSS `polygon()` through points, in pixels. */
export function polygon(ps: readonly Point[]): string {
  return `polygon(${ps.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})`;
}

/** The points moved twelve times as far from their centre: far past any edge. */
export function grow(ps: readonly Point[]): Point[] {
  const cx = mean(ps, 0);
  const cy = mean(ps, 1);
  return ps.map(([x, y]) => [cx + (x - cx) * 12, cy + (y - cy) * 12]);
}

/**
 * The affine map (turn, scale, the plan's tilt, move) that best puts points `a` onto points `b`.
 * Both are the same flat outline, seen straight down in the room and at an angle on the plan, so it
 * fits exactly.
 */
export function fit(a: readonly Point[], b: readonly Point[]): Affine {
  const n = a.length;
  const ma = [mean(a, 0), mean(a, 1)] as const;
  const mb = [b.reduce((s, p) => s + p[0], 0) / n, b.reduce((s, p) => s + p[1], 0) / n] as const;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  let ux = 0;
  let uy = 0;
  let vx = 0;
  let vy = 0;
  a.forEach((p, i) => {
    const q = b[i] ?? [NaN, NaN];
    const x = p[0] - ma[0];
    const y = p[1] - ma[1];
    const u = q[0] - mb[0];
    const v = q[1] - mb[1];
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    ux += u * x;
    uy += u * y;
    vx += v * x;
    vy += v * y;
  });
  const det = sxx * syy - sxy * sxy || 1;
  const A = (ux * syy - uy * sxy) / det;
  const C = (uy * sxx - ux * sxy) / det;
  const B = (vx * syy - vy * sxy) / det;
  const D = (vy * sxx - vx * sxy) / det;
  return {
    a: A,
    b: B,
    c: C,
    d: D,
    tx: mb[0] - A * ma[0] - C * ma[1],
    ty: mb[1] - B * ma[0] - D * ma[1],
  };
}

/**
 * The CSS transform for an element whose top left is at `s` on screen that maps a point `p` of the
 * screen to `A p + t`.
 */
export function xf(f: Affine, s: { readonly x: number; readonly y: number }): string {
  return `matrix(${String(f.a)}, ${String(f.b)}, ${String(f.c)}, ${String(f.d)}, ${String(f.a * s.x + f.c * s.y + f.tx - s.x)}, ${String(f.b * s.x + f.d * s.y + f.ty - s.y)})`;
}

/** The first of the values that is a string with something in it, or an empty string. */
function firstId(...values: unknown[]): string {
  for (const v of values) if (typeof v === "string" && v !== "") return v;
  return "";
}

/** What says that two items are the same thing: the first of its entities, or its id. */
export function itemKey(it: Item): string {
  return firstId(it.entity, it.top, it.climate[0], it.sensors[0]?.entity, it.occupancy, it.id);
}

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

function walk(v: unknown, states: Hass["states"], out: string[]): string[] {
  if (typeof v === "string") {
    if (ENTITY_ID.test(v) && Object.hasOwn(states, v)) out.push(v);
  } else if (Array.isArray(v)) {
    for (const x of v as readonly unknown[]) walk(x, states, out);
  } else if (v && typeof v === "object") {
    for (const x of Object.values(v)) walk(x, states, out);
  }
  return out;
}

/**
 * Every entity an item shows. The charger or a car brings everything its window shows: its costs,
 * its session, the car's values are on the picture with it.
 */
export function itemIds(it: Item, ev: Ev | null, states: Hass["states"] | undefined): string[] {
  let part: unknown = null;
  if (it.type === "ev" && ev) {
    if (it.show === "charger") part = ev.charger;
    else part = ev.cars[Number(it.car) || 0];
  }
  return [
    it.entity,
    it.top,
    it.bottom,
    it.occupancy,
    ...it.climate,
    ...it.temperature,
    ...it.humidity,
    ...it.floor,
    ...it.co2,
    ...it.sensors.map((x) => x.entity),
    ...(part && states ? walk(part, states, []) : []),
  ].filter((x): x is string => !!x);
}

/** The HA area of an entity, its own or its device's; null when HA does not list it. */
export function areaOf(hass: Hass | undefined, id: string): string | null | undefined {
  const e = hass?.entities?.[id];
  if (!e) return null;
  return nonEmpty(e.area_id) ?? (e.device_id ? hass.devices?.[e.device_id]?.area_id : undefined);
}

/** The icon of an entity's HA area, its own or its device's; null where the area has none. */
export function areaIcon(hass: Hass | undefined, id: string): string | null {
  const area = areaOf(hass, id);
  return nonEmpty(area ? hass?.areas?.[area]?.icon : undefined) ?? null;
}

/** An entity's labels and its device's, as HA's frontend has them. */
export function labels(hass: Hass | undefined, id: string): string[] {
  const e = hass?.entities?.[id];
  const d = e?.device_id ? hass?.devices?.[e.device_id] : null;
  return [...(e?.labels ?? []), ...(d?.labels ?? [])];
}

/** The HA areas a room is, as its `area:` gives one or several. */
export function roomAreas(r: Yaml): readonly unknown[] {
  return r.area ? list(r.area) : [];
}

/** A room's name: its HA area's (several: joined), else its `name:`, else its id. */
export function roomName(hass: Hass | undefined, r: Yaml): string {
  const fromAreas = roomAreas(r)
    .map((a) => hass?.areas?.[String(a)]?.name)
    .filter(Boolean)
    .join(" · ");
  if (fromAreas) return fromAreas;
  return nonEmpty(r.name) ?? nonEmpty(r.id) ?? "";
}

/**
 * Whether an item is one a room shows only under "All": what is seldom used there. An item says so
 * with `room_extra`; else motion and temperatures are, as they are read on the overview, unless
 * `ui.room_hide_motion` or `ui.room_hide_climate` is false.
 */
export function roomExtra(it: Item | undefined, ui: Ui): boolean {
  if (!it) return false;
  if (it.room_extra != null) return !!it.room_extra;
  return (
    (it.type === "motion" && ui.room_hide_motion !== false) ||
    (it.type === "climate" && ui.room_hide_climate !== false)
  );
}

function rank(id: string): number {
  const i = ROOM_RANK.indexOf(domainOf(id));
  return i < 0 ? 99 : i;
}

function nameOf(hass: Hass, id: string): string {
  return nonEmpty(attr(hass.states[id], "friendly_name")) ?? id;
}

/**
 * Everything of a room's HA areas that has no place on the picture, one per device with its main
 * entity, and the areas' scenes and scripts, by name. What the picture shows (`shown`), and every
 * other entity of a device it shows, is left out.
 */
export function roomThings(
  hass: Hass,
  areas: readonly unknown[],
  shown: ReadonlySet<string>,
  name: string,
): RoomThings {
  const ents = hass.entities ?? {};
  const devs = hass.devices ?? {};
  const placedDev = new Set(
    [...shown].map((id) => ents[id]?.device_id).filter((d): d is string => !!d),
  );
  const scenes: string[] = [];
  const rows = new Map<string, [string, ...string[]]>();
  for (const [id, e] of Object.entries(ents)) {
    const dom = domainOf(id);
    const area = nonEmpty(e.area_id) ?? (e.device_id ? devs[e.device_id]?.area_id : undefined);
    if (!areas.includes(area) || e.hidden || e.entity_category || !hass.states[id]) continue;
    if (ROOM_SKIP.has(dom)) continue;
    if (dom === "scene" || dom === "script") {
      scenes.push(id);
      continue;
    }
    if (shown.has(id) || (e.device_id && placedDev.has(e.device_id))) continue;
    const k = nonEmpty(e.device_id) ?? id;
    const row = rows.get(k);
    if (row) row.push(id);
    else rows.set(k, [id]);
  }
  const things = [...rows.entries()]
    .map(([k, ids]): RoomThing => {
      ids.sort((a, b) => rank(a) - rank(b));
      const main = ids[0];
      const d = devs[k];
      const own = d ? (nonEmpty(d.name_by_user) ?? nonEmpty(d.name)) : null;
      return { id: main, n: ids.length, name: own ?? nameOf(hass, main) };
    })
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  scenes.sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b)));
  return { scenes, list: things, name };
}

/**
 * Scenes and scripts, the one used last first (a scene's state is when it was turned on; a
 * script's, its last run), the ones never used after them.
 */
export function recentScenes(hass: Hass, ids: readonly string[]): string[] {
  const when = (id: string): number => {
    const s = hass.states[id];
    return Date.parse(String(id.startsWith("script.") ? attr(s, "last_triggered") : s?.state)) || 0;
  };
  return [...ids].sort((a, b) => when(b) - when(a) || 0);
}
