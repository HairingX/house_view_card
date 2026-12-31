/**
 * Curtains, windows, garage doors and a room's scenes: where the fabric is and where it is going,
 * whether a thing is covered, which scene ran last in a room, and how a room's curtains group.
 *
 * @packageDocumentation
 */

import { attr, attrNum, attrStr, type Hass, type HassEntity } from "../core/hass.ts";
import { isYaml, list, nonEmpty, str, strings, type Yaml } from "../core/values.ts";
import type { CoverItem, CoverRoomItem } from "../config/card.ts";
import { warn } from "../core/log.ts";
import { t } from "../core/i18n.ts";

/** Home Assistant's states, by entity id. */
export type States = Hass["states"];

/** The fabric as [from, to], fractions of the window's height from its top. */
export type Fabric = readonly [number, number];

/** A scene ran this long before a curtain moved, and the room counts as set by hand. */
const CUSTOM_AFTER_MS = 180000;

/** The thing's text with its first letter in upper case. */
export function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The id a curtain is known by: its entity, or its top rail's. */
export function coverKey(c: CoverItem): string | undefined {
  return nonEmpty(c.entity) ?? c.top;
}

/** The entity's state, if there is an entity. */
function stateOf(states: States | undefined, id: string | undefined): HassEntity | undefined {
  return id === undefined ? undefined : states?.[id];
}

/** Home Assistant's bit in `supported_features` for a cover that can be sent to a position. */
const SET_POSITION = 4;

/** A cover's position in percent open; one that reports none is all open or shut, as its state says. */
export function position(states: States | undefined, id: string | undefined): number {
  const s = stateOf(states, id);
  const v = attrNum(s, "current_position");
  if (Number.isFinite(v)) return v;
  return s?.state === "open" || s?.state === "closing" ? 100 : 0;
}

/** Whether a cover only opens and closes: Home Assistant says it takes no position. */
export function onlyOpens(states: States | undefined, id: string | undefined): boolean {
  const f = attrNum(stateOf(states, id), "supported_features");
  return Number.isFinite(f) && (f & SET_POSITION) === 0;
}

/** Whether Home Assistant cannot reach a cover, or does not have it. */
export function unreachable(s: HassEntity | undefined): boolean {
  return !s || s.state === "unavailable";
}

/**
 * Where a cover is going: its target position, or where it is when it reports no target. One that
 * reports no position at all goes all the way its state says.
 */
function target(states: States | undefined, id: string | undefined): number {
  const v = attr(stateOf(states, id), "target_position");
  const n = v === "" || v === null || v === undefined ? NaN : Number(v);
  if (Number.isFinite(n)) return n;
  const s = stateOf(states, id);
  if (!Number.isFinite(attrNum(s, "current_position"))) {
    if (s?.state === "opening") return 100;
    if (s?.state === "closing") return 0;
  }
  return position(states, id);
}

/** Where the fabric is now. */
export function fabricNow(c: CoverItem, states: States | undefined): Fabric {
  return c.kind === "tdbu"
    ? [position(states, c.top) / 100, 1 - position(states, c.bottom) / 100]
    : [0, 1 - position(states, c.entity) / 100];
}

/**
 * Where the fabric is going: the target position when the cover has one, else where it is. A
 * missing, empty or unreadable target is none; 0 is a real one.
 */
export function fabricTarget(c: CoverItem, states: States | undefined): Fabric {
  return c.kind === "tdbu"
    ? [target(states, c.top) / 100, 1 - target(states, c.bottom) / 100]
    : [0, 1 - target(states, c.entity) / 100];
}

/** Whether a window is shut, or a curtain's fabric covers more than a sliver. */
function coveredBy(c: CoverItem, states: States | undefined, f: Fabric): boolean {
  if (c.kind === "window") return stateOf(states, c.entity)?.state !== "open";
  return f[1] - f[0] > 0.05;
}

/** Whether the cover covers the window now. */
export function coveredNow(c: CoverItem, states: States | undefined): boolean {
  return coveredBy(c, states, c.kind === "window" ? [0, 0] : fabricNow(c, states));
}

/** Whether the cover covers the window once it gets where it is going. */
export function covered(c: CoverItem, states: States | undefined): boolean {
  return coveredBy(c, states, c.kind === "window" ? [0, 0] : fabricTarget(c, states));
}

/** A position to send to a cover, and when. */
export interface FabricMove {
  readonly entity: string | undefined;
  readonly position: number;
  /** `now`; `soon`, once the current task is done; or `later`, after the card's TDBU delay. */
  readonly when: "now" | "soon" | "later";
}

/**
 * The positions that bring the fabric to [a, b]. A top-down bottom-up curtain moves each rail
 * only when it is more than a step away; when both rails go up, the bottom rail would stop
 * against the top rail, so it waits until the top one has moved away.
 */
export function fabricMoves(
  c: CoverItem,
  a0: number,
  b0: number,
  states: States | undefined,
): FabricMove[] {
  const a = Math.max(0, Math.min(1, a0));
  const b = Math.max(a, Math.min(1, b0));
  if (c.kind !== "tdbu")
    return [{ entity: c.entity, position: Math.round((1 - b) * 100), when: "now" }];
  const top = Math.round(a * 100);
  const bottom = Math.round((1 - b) * 100);
  const moveTop = Math.abs(position(states, c.top) - top) > 1;
  const moveBottom = Math.abs(position(states, c.bottom) - bottom) > 1;
  const later = moveTop && top < position(states, c.top) && bottom > position(states, c.bottom);
  const moves: FabricMove[] = [];
  if (moveTop) moves.push({ entity: c.top, position: top, when: "now" });
  if (moveBottom)
    moves.push({ entity: c.bottom, position: bottom, when: later ? "later" : "soon" });
  return moves;
}

/** A room's scenes that Home Assistant has; a `scenes:` that is no list is reported and ignored. */
export function roomScenes(r: Yaml, states: States | undefined): string[] {
  if (!states) return [];
  if (Array.isArray(r.scenes))
    return (r.scenes as readonly unknown[]).filter(
      (id): id is string => typeof id === "string" && !!states[id],
    );
  if (r.scenes) warn(`${String(r.id)}: scenes is a list of scene entities`, r.scenes);
  return [];
}

/** A scene's name, without the room's name or the words `strip:` takes off its front. */
export function sceneName(id: string, states: States, r?: Yaml): string {
  const friendly = attrStr(states[id], "friendly_name");
  let n = (friendly === undefined || friendly === "" ? id : friendly).replace(/\s+/g, " ");
  for (const s of strings(r?.strip))
    if (n.toLowerCase().startsWith(s.toLowerCase() + " ")) n = n.slice(s.length + 1);
  const room = nonEmpty(r?.name);
  if (room !== null && n.toLowerCase().startsWith(room.toLowerCase() + " "))
    n = n.slice(room.length + 1);
  return cap(n);
}

/** The scene that ran last in the room (a scene's state is when it last ran), or null. */
export function lastScene(r: Yaml, states: States | undefined): string | null {
  let best: string | null = null;
  let bt = 0;
  for (const id of roomScenes(r, states)) {
    const t = Date.parse(String(states?.[id]?.state));
    if (t > bt) {
      bt = t;
      best = id;
    }
  }
  return best;
}

/**
 * What the room's chip says: the scene that ran last, `Custom` when a curtain of the room moved
 * well after it, or the room's name when no scene ran.
 */
export function roomState(r: CoverRoomItem, states: States, covers: readonly CoverItem[]): string {
  const best = lastScene(r, states);
  if (best === null) return r.name;
  const bt = Date.parse(String(states[best]?.state));
  const ct = Math.max(
    0,
    ...covers
      .filter((c) => c.cover_room === r.id && c.kind !== "window")
      .flatMap((c) => [c.entity, c.top, c.bottom])
      .filter((id): id is string => !!id)
      .map((id) => Date.parse(String(states[id]?.last_updated)) || 0),
  );
  return ct > bt + CUSTOM_AFTER_MS ? t("sceneCustom") : sceneName(best, states, r);
}

/** A room's favorites: a scene's id, `{ scene, name, icon }` or `{ items, name, icon }`. */
export function favorites(r: Yaml, states: States): Yaml[] {
  return list(r.favorites)
    .map((x) => (typeof x === "string" ? { scene: x } : isYaml(x) ? x : {}))
    .filter((x) => !!x.items || (typeof x.scene === "string" && !!states[x.scene]));
}

/** A group of curtains in a room's window. */
export interface CurtainGroup {
  readonly name: string;
  readonly list: readonly CoverItem[];
}

/** A room's curtains as its window shows them. */
export interface RoomCurtains {
  /** The groups, in order; null when the room has none. */
  readonly groups: readonly CurtainGroup[] | null;
  /** The curtains that move on a tap, in the groups' order when there are groups. */
  readonly plain: readonly CoverItem[];
  /** The protected ones, which open only on a hold. */
  readonly protect: readonly CoverItem[];
}

/**
 * A room's curtains, each once. `groups: [{ name, covers }]` orders and groups them, and may take
 * a curtain of another room; curtains in no group follow in a group of their own.
 */
export function roomCurtains(r: Yaml, covers: readonly CoverItem[]): RoomCurtains {
  const seen = new Set<string | undefined>();
  const cs = covers.filter((c) => {
    if (c.cover_room !== r.id || seen.has(coverKey(c))) return false;
    seen.add(coverKey(c));
    return true;
  });
  const byId = (id: unknown): CoverItem | undefined =>
    covers.find((c) => coverKey(c) === id || c.bottom === id);
  const groups: CurtainGroup[] = list(r.groups)
    .map((g0) => {
      const g = isYaml(g0) ? g0 : {};
      return {
        name: str(g.name) ?? "",
        list: list(g.covers)
          .map(byId)
          .filter((c): c is CoverItem => !!c && !c.protect),
      };
    })
    .filter((g) => g.list.length > 0);
  const inGroup = new Set(groups.flatMap((g) => g.list.map(coverKey)));
  const rest = cs.filter((c) => !c.protect && !inGroup.has(coverKey(c)));
  if (groups.length && rest.length) groups.push({ name: "", list: rest });
  return {
    groups: groups.length ? groups : null,
    plain: groups.length ? groups.flatMap((g) => g.list) : cs.filter((c) => !c.protect),
    protect: cs.filter((c) => c.protect),
  };
}

/** A curtain's name in its window: its entity's name without a trailing `curtain`, `top`, ... */
export function curtainName(states: States, stateId: string | undefined, fallback: string): string {
  const friendly = attrStr(stateId === undefined ? undefined : states[stateId], "friendly_name");
  return cap(
    (friendly === undefined || friendly === "" ? fallback : friendly).replace(
      / (curtain top|top|curtain)$/i,
      "",
    ),
  );
}

/** What a roof window's, a roof shade's or a garage door's tile says about it. */
export function skyStatus(s: HassEntity | undefined): string {
  if (!s || s.state === "unavailable") return t("unavailable");
  if (s.state === "unknown") return cap(t("unknown"));
  const p = attrNum(s, "current_position");
  if (s.state === "opening") return t("opening");
  if (s.state === "closing") return t("closing");
  if (s.state === "closed") return t("closed");
  return Number.isFinite(p) && p < 100 ? t("openPercent", { p: Math.round(p) }) : t("open");
}

/** Whether the cover is moving. */
export function moving(s: HassEntity | undefined): boolean {
  return s?.state === "opening" || s?.state === "closing";
}

/**
 * A garage door's outline: in its room's own picture while that room is open (`room_door`, in
 * the room `door_room` names), on the plan otherwise (`door`). Null when it
 * is not drawn.
 */
export function doorPoints(c: CoverItem, openRoom: string | null): readonly unknown[] | null {
  const pts =
    openRoom !== null ? (openRoom === nonEmpty(c.door_room) ? c.room_door : null) : c.door;
  return Array.isArray(pts) ? (pts as readonly unknown[]) : null;
}

/** Points as an SVG `points` attribute. */
export function pointsAttr(pts: readonly unknown[]): string {
  return pts
    .map((p) => (Array.isArray(p) ? (p as readonly unknown[]).join(",") : String(p)))
    .join(" ");
}

/** How a garage door is drawn. */
export interface DoorLook {
  /** Its classes. */
  readonly cls: string;
  /** How far it is closed while it is neither shut nor reporting no position; else null. */
  readonly closed: number | null;
}

/** How a garage door is drawn: shut, moving or open, unavailable, dimmed with its button. */
export function doorLook(s: HassEntity | undefined, dim: boolean): DoorLook {
  const p = attrNum(s, "current_position");
  const st = s?.state;
  const shut = st === "closed" || (Number.isFinite(p) && p <= 2);
  const cls =
    "door" +
    (shut ? " shut" : moving(s) ? " moving" : " open") +
    (!s || st === "unavailable" ? " unavailable" : "") +
    (dim ? " dim" : "");
  return { cls, closed: Number.isFinite(p) && !shut ? Math.max(0, 1 - p / 100) : null };
}

/** A curtain's marker, in the units of its 28 by 36 picture. */
export interface CurtainGlyph {
  /** Where the fabric starts, and how tall it is. */
  readonly y: number;
  readonly h: number;
  /** Its shadow where it is going, while it is on its way; else null. */
  readonly shadow: { readonly y: number; readonly h: number } | null;
  /** The fabric's stripes. */
  readonly stripes: readonly number[];
}

/** A curtain's marker: the fabric where it is now, and a shadow where it is going. */
export function curtainGlyph(now: Fabric, to: Fabric): CurtainGlyph {
  const [a, f] = now;
  const [ta, tf] = to;
  const y = 6 + a * 27;
  const h = Math.max(0, (f - a) * 27);
  let shadow: CurtainGlyph["shadow"] = null;
  if (Math.abs(ta - a) > 0.03 || Math.abs(tf - f) > 0.03) {
    const sh = Math.max(0, (tf - ta) * 27);
    if (sh > 0.5) shadow = { y: 6 + ta * 27, h: sh };
  }
  const stripes: number[] = [];
  if (h > 0.5) for (let s = y + 3; s < y + h - 0.5; s += 3) stripes.push(s);
  return { y, h, shadow, stripes };
}
