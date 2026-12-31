/**
 * The card's configuration: the YAML file and the card's own keys read, checked and given their
 * defaults. The YAML only says what is different; every default lives here.
 *
 * @packageDocumentation
 */

import {
  bool,
  isYaml,
  list,
  nonEmpty,
  num,
  point,
  str,
  strings,
  yaml,
  type Point,
  type Yaml,
} from "../core/values.ts";
import { readAction, type ActionConfig } from "./actions.ts";
import { normIcons, type IconMap } from "./icons.ts";
import { normMusic, type MusicConfig } from "./music.ts";
import { readWindows, type WindowConfig } from "./windows.ts";
import { warn } from "../core/log.ts";

/** Where a card-level part (the tab bar, the warnings, a control) sits on the card. */
export const POSITIONS = [
  "top-left",
  "top",
  "top-right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;

/** One of the six places on the card. */
export type Position = (typeof POSITIONS)[number];

/** What a motion sensor's sensors can be: the name each is shown by, and whether it sees movement. */
export const MOTION_TYPES = {
  pir: { label: "motionPir", moves: true },
  mmwave: { label: "motionMmwave", moves: false },
  motion: { label: "motionMotion", moves: true },
  presence: { label: "motionPresence", moves: false },
} as const;

/** A kind of motion sensor. */
export type MotionType = keyof typeof MOTION_TYPES;

/** One sensor of a motion item. */
export interface MotionSensor extends Yaml {
  readonly entity: string;
  readonly type: MotionType;
  readonly name?: string;
}

/** One bin of a waste item. */
export interface Bin extends Yaml {
  readonly entity?: string;
  readonly out?: string;
  readonly icon?: string;
  readonly color?: string;
  readonly name?: string;
}

/** What every item has, whatever its type; anything else the YAML gives is kept, not yet read. */
export interface ItemBase extends Yaml {
  readonly type: ItemType;
  /** The tab it is on, or `room:<id>` for a room's own item. */
  readonly tab: string;
  readonly entity?: string;
  readonly at?: Point;
  readonly compact_at?: Point;
  readonly room_at?: Point;
  readonly name?: string;
  readonly icon?: string;
  readonly window?: string;
  /** What a tap does; without it, what suits the entity's domain. */
  readonly tap_action?: ActionConfig;
  /** What a hold does; without it, the history when it has one, else Home Assistant's dialog. */
  readonly hold_action?: ActionConfig;
  readonly show?: string;
  readonly top?: string;
  readonly bottom?: string;
  readonly occupancy?: string;
  /** The room an item of a room's own belongs to. */
  readonly _room?: string;
  readonly climate: readonly string[];
  readonly temperature: readonly string[];
  readonly humidity: readonly string[];
  readonly floor: readonly string[];
  readonly co2: readonly string[];
  readonly sensors: readonly MotionSensor[];
  readonly automation: readonly unknown[];
  readonly bins: readonly Bin[];
}

/** A light: an icon to toggle, and the glow of its layer. */
export interface LightItem extends ItemBase {
  readonly type: "light";
  readonly at: Point;
}

/** Any entity: an icon, its state, or both. */
export interface EntityItem extends ItemBase {
  readonly type: "entity";
  readonly at: Point;
}

/** A room's climate: its temperature tile. */
export interface ClimateItem extends ItemBase {
  readonly type: "climate";
  readonly at: Point;
}

/** A curtain, a roller blind, a window or a garage door. */
export interface CoverItem extends ItemBase {
  readonly type: "cover";
  readonly at: Point;
  /** `tdbu` (top-down bottom-up, with `top` and `bottom`), `roller`, `window`, `garage`, ... */
  readonly kind: string;
  /** Whether it moves only on a hold. */
  readonly protect: boolean;
}

/** A room's curtains as one chip: the last scene run, and every curtain on a tap. */
export interface CoverRoomItem extends ItemBase {
  readonly type: "cover_room";
  readonly id: string;
  readonly name: string;
}

/** A camera: a live tile, and a dot where it hangs. */
export interface CameraItem extends ItemBase {
  readonly type: "camera";
  readonly entity: string;
}

/** The bins: the next collection by the road. */
export interface WasteItem extends ItemBase {
  readonly type: "waste";
  readonly at: Point;
  /** From when on the day before (HH:MM) a bin not out yet is red. */
  readonly red_from: string;
}

/** The car or the charger. */
export interface EvItem extends ItemBase {
  readonly type: "ev";
  readonly at: Point;
  readonly show: "car" | "charger";
  /** The car's number in `ev.cars`, or its name. */
  readonly car: unknown;
}

/** A washer or a dryer. */
export interface ApplianceItem extends ItemBase {
  readonly type: "appliance";
  readonly at: Point;
  readonly entity: string;
}

/** A motion sensor, of one or more sensors. */
export interface MotionItem extends ItemBase {
  readonly type: "motion";
  readonly at: Point;
}

/** Where a tab shows the warnings pinned on the house. */
export interface WarningPinsItem extends ItemBase {
  readonly type: "warning_pins";
}

/** Anything on a tab or in a room. */
export type Item =
  | LightItem
  | EntityItem
  | ClimateItem
  | CoverItem
  | CoverRoomItem
  | CameraItem
  | WasteItem
  | EvItem
  | ApplianceItem
  | MotionItem
  | WarningPinsItem;

/** An item's type. */
export type ItemType =
  | "light"
  | "entity"
  | "climate"
  | "cover"
  | "cover_room"
  | "camera"
  | "waste"
  | "ev"
  | "appliance"
  | "motion"
  | "warning_pins";

/** A layer of markers over the house. */
export interface Tab extends Yaml {
  readonly id: string;
  readonly name: string;
  readonly icon?: string;
  /** Its markers only show; a tap goes through to the room under them. */
  readonly indicators?: boolean;
  readonly items: readonly Item[];
}

/** A room opened by a tap on its floor. */
export interface RoomConfig extends Yaml {
  readonly id: string;
  readonly items: readonly Item[];
}

/** The picture and day and night. */
export interface Background extends Yaml {
  readonly manifest?: string;
  /** `sun`, or an entity that is `on` at night. */
  readonly night: string;
  readonly lux_entity?: string;
  readonly lux_threshold: number;
  readonly lux_day: number;
  readonly night_brightness: number;
  /** Seconds between the top and the bottom rail of a TDBU curtain. */
  readonly tdbu_delay: number;
  readonly crop?: Crop;
}

/** What part of the picture is shown: fractions of its width and height. */
export interface Crop {
  /** Never cut: x0, y0, x1, y1. */
  readonly min?: readonly number[];
  /** Never beyond. */
  readonly max?: readonly number[];
  readonly margin?: number;
  readonly adaptive?: boolean;
}

/** How the tab bar is shown. */
export interface TabsUi {
  readonly position: Position;
  /** `icon`, `icon_text` or `text`. */
  readonly display: string;
  /** `auto`, `open` or `closed`. */
  readonly collapse: string;
}

/** How the warnings are shown. */
export interface WarningsUi {
  readonly position: Position;
  readonly max: number;
  readonly collapse: string;
  /** The widest a line may be: pixels, or a CSS length. */
  readonly width: number | string;
}

/** Going back to the home tab after a while without a touch. */
export interface IdleUi {
  readonly seconds: number;
  readonly camera_seconds: number;
  readonly tab?: string;
}

/** The card's own look and behaviour. */
export interface Ui {
  readonly fit: boolean;
  readonly height?: string;
  readonly tabs: TabsUi;
  readonly warnings: WarningsUi;
  readonly idle: IdleUi;
  readonly room_hide_motion?: unknown;
  readonly room_hide_climate?: unknown;
  readonly room_panel: "open" | "closed";
  readonly icons: IconMap;
  readonly hold_to_press?: string;
  /** The entities a device's window lists first, in this order. */
  readonly device_first: readonly string[];
  readonly debug_taps: boolean;
  readonly show_position: boolean;
  readonly hide_unavailable_label: string | null;
}

/** The battery source of warnings. */
export interface BatteryWarnings extends Yaml {
  readonly below: number;
  readonly exclude_label: string | null;
  readonly exclude_models: readonly string[];
  readonly exclude_integrations: readonly string[];
  readonly exclude: readonly string[];
}

/** The offline source of warnings. */
export interface OfflineWarnings extends Yaml {
  readonly after_minutes: number;
  readonly exclude_label: string | null;
  readonly exclude_integrations: readonly string[];
  readonly exclude: readonly string[];
}

/** The source of warnings for what is placed on the plan. */
export interface PlacedWarnings extends Yaml {
  readonly after_minutes: number;
}

/** Which warning sources are on, and the rules written. */
export interface Warnings {
  readonly rules: readonly Yaml[];
  readonly battery: BatteryWarnings | false;
  readonly offline: OfflineWarnings | false;
  readonly missing: boolean;
  readonly placed: PlacedWarnings | false;
  /** For the devices of these entities, only these say whether the device is unavailable. */
  readonly key_entities: readonly string[];
}

/** The charger and the cars. */
export interface Ev {
  readonly charger: Yaml | null;
  readonly cars: readonly Yaml[];
  readonly prices: Yaml | null;
  readonly title: string | null;
  readonly picture: unknown;
  /** The name of a window in `windows:` that is the charging window. */
  readonly window?: string;
}

/** The card's configuration, read and given its defaults. */
export interface CardConfig {
  readonly background: Background;
  readonly ui: Ui;
  readonly warnings: Warnings;
  readonly tabs: readonly Tab[];
  /** Windows put together in the YAML, by name. */
  readonly windows: Readonly<Record<string, WindowConfig>>;
  readonly controls: readonly Yaml[];
  readonly ev: Ev | null;
  readonly rooms: readonly RoomConfig[];
  /** The Music page and the Music link, or null. */
  readonly music: MusicConfig | null;
}

function position(value: unknown, fallback: Position): Position {
  return POSITIONS.find((p) => p === value) ?? fallback;
}

function numOr(value: unknown, fallback: number): number {
  return num(value) ?? fallback;
}

/** The entries of a list that have an id; each other one is named and left out. */
function withIds(value: unknown, key: string): (Yaml & { readonly id: string })[] {
  return list(value).flatMap((entry, i) => {
    if (isYaml(entry) && typeof entry.id === "string" && entry.id !== "")
      return [{ ...entry, id: entry.id }];
    warn(`${key}[${String(i)}] has no id, so it is left out`, entry);
    return [];
  });
}

/** Says why an item is left out, and leaves it out. */
function bad(tab: string, why: string, raw: unknown): null {
  warn(`tab ${tab}: ${why}`, raw);
  return null;
}

function motionSensor(value: unknown): MotionSensor | Yaml | null {
  const x = typeof value === "string" ? { entity: value } : value;
  return isYaml(x) && typeof x.entity === "string" ? x : null;
}

function isMotionType(value: unknown): value is MotionType {
  return typeof value === "string" && Object.hasOwn(MOTION_TYPES, value);
}

/** The fields every item has, read from its YAML. */
function base(raw: Yaml, type: ItemType, tab: string, room?: string): ItemBase {
  const out: Record<string, unknown> = { ...raw, type, tab };
  for (const key of ["entity", "name", "icon", "window", "show", "top", "bottom", "occupancy"])
    out[key] = str(raw[key]);
  out._room = room;
  for (const key of ["at", "compact_at", "room_at"]) out[key] = point(raw[key]);
  for (const key of ["tap_action", "hold_action"]) out[key] = readAction(raw[key]);
  for (const key of ["climate", "temperature", "humidity", "floor", "co2"])
    out[key] = strings(raw[key]);
  out.sensors = [];
  out.automation = list(raw.automation);
  out.bins = list(raw.bins)
    .map((b) => (typeof b === "string" ? { entity: b } : b))
    .filter(isYaml);
  return Object.fromEntries(
    Object.entries(out).filter(([, v]) => v !== undefined),
  ) as unknown as ItemBase;
}

/** An item's type: the one given, else its entity's domain, else a cover for two rails, else an entity. */
export function itemType(raw: Yaml): string | undefined {
  const entity = str(raw.entity);
  const domain = entity?.split(".")[0];
  const implied: Record<string, ItemType> = {
    light: "light",
    cover: "cover",
    camera: "camera",
    climate: "climate",
  };
  return (
    str(raw.type) ??
    (domain !== undefined ? implied[domain] : undefined) ??
    (raw.top && raw.bottom ? "cover" : entity ? "entity" : undefined)
  );
}

/**
 * An item read from its YAML, or null when it cannot be shown: what is wrong is said in the
 * console. A string is an entity. The type follows from the entity's domain where none is given.
 */
export function normItem(value: unknown, tab: string, room?: string): Item | null {
  const raw: Yaml = typeof value === "string" ? { entity: value } : yaml(value);
  const entity = str(raw.entity);
  const domain = entity?.split(".")[0];
  const type = itemType(raw);
  if (!type) return bad(tab, "item without type or entity", raw);
  if (type === "warning_pins") return { ...base({}, type, tab), type };
  const it = base(raw, type as ItemType, tab, room);
  const at = it.at;
  switch (type) {
    case "climate":
      if (!at) return bad(tab, "climate without at", raw);
      return {
        ...it,
        type,
        at,
        climate: strings(raw.climate ?? (domain === "climate" ? entity : undefined)),
      };
    case "cover_room": {
      const id = str(raw.id);
      if (!id) return bad(tab, "cover_room without id", raw);
      return { ...it, type, id, name: it.name ?? id };
    }
    case "camera":
      if (!entity || !(at ?? point(yaml(raw.tile).at)))
        return bad(tab, "camera needs entity and at", raw);
      return { ...it, type, entity };
    case "waste":
      if (!at || !it.bins.length) return bad(tab, "waste needs at and bins", raw);
      return { ...it, type, at, red_from: str(raw.red_from) ?? "17:00" };
    case "ev":
      if (!at) return bad(tab, "ev needs at", raw);
      return { ...it, type, at, show: raw.show === "car" ? "car" : "charger", car: raw.car ?? 0 };
    case "appliance":
      if (!at || !entity) return bad(tab, "appliance needs entity and at", raw);
      return { ...it, type, at, entity };
    case "motion": {
      if (!at) return bad(tab, "motion without at", raw);
      if (raw.motion || raw.presence || raw.kinds)
        return bad(
          tab,
          "motion: write its sensors as sensors: [{ entity, type: pir | mmwave | motion | presence, name }]",
          raw,
        );
      const sensors = list(raw.sensors)
        .map(motionSensor)
        .filter((x): x is Yaml => x !== null);
      const odd = sensors.find((x) => x.type !== undefined && !isMotionType(x.type));
      if (odd)
        return bad(
          tab,
          `motion: sensor type ${String(odd.type)} is none of ${Object.keys(MOTION_TYPES).join(", ")}`,
          raw,
        );
      if (!it.occupancy && !sensors.length)
        return bad(tab, "motion needs occupancy or sensors", raw);
      return {
        ...it,
        type,
        at,
        sensors: sensors.map((x): MotionSensor => ({
          ...x,
          entity: String(x.entity),
          type: isMotionType(x.type) ? x.type : "motion",
          ...(typeof x.name === "string" ? { name: x.name } : {}),
        })),
      };
    }
    case "cover": {
      if (!at || !(entity ?? (it.top && it.bottom)))
        return bad(tab, "cover needs at and entity (or top + bottom)", raw);
      const kind = it.top ? "tdbu" : (str(raw.kind) ?? "roller");
      return {
        ...it,
        type,
        at,
        kind,
        protect: bool(raw.protect) ?? ["window", "garage"].includes(kind),
      };
    }
    case "light":
    case "entity":
      if (!at) return bad(tab, `${type} without at`, raw);
      return { ...it, type, at };
    default:
      if (!at) return bad(tab, `${type} without at`, raw);
      return bad(tab, `unknown item type ${type}`, raw);
  }
}

/** A list of the strings in it, or what a single string is. */
function stringsOr(value: unknown): readonly string[] {
  return strings(value);
}

/** A warning source written as `true` or as its settings, with its defaults; false when not written. */
function source<T extends Yaml>(value: unknown, defaults: T): T | false {
  if (!value) return false;
  return withDefaults(defaults, value === true ? {} : yaml(value));
}

/** The settings given, each kept only when it is of its default's kind: a list, a string, a number. */
function withDefaults<T extends Yaml>(defaults: T, given: Yaml): T {
  const out: Record<string, unknown> = { ...given };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = given[key];
    const fits = Array.isArray(fallback)
      ? Array.isArray(value)
      : fallback === null
        ? typeof value === "string"
        : typeof value === typeof fallback;
    out[key] = fits ? value : fallback;
  }
  return out as T;
}

/** The mapping without the keys given. */
function omit(value: Yaml, keys: readonly string[]): Yaml {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

function crop(value: unknown): Crop | undefined {
  if (!isYaml(value)) return undefined;
  const box = (v: unknown): readonly number[] | undefined =>
    Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === "number") ? v : undefined;
  const out: { -readonly [K in keyof Crop]: Crop[K] } = {};
  const min = box(value.min);
  const max = box(value.max);
  const margin = num(value.margin);
  const adaptive = bool(value.adaptive);
  if (min) out.min = min;
  if (max) out.max = max;
  if (margin !== undefined) out.margin = margin;
  if (adaptive !== undefined) out.adaptive = adaptive;
  return out;
}

/**
 * The configuration read and given its defaults.
 *
 * @throws Error when it has no tab.
 */
/** How long the card waits untouched before it goes back, from `ui.idle`. */
export function idleUi(value: unknown): IdleUi {
  const idle = yaml(value);
  return {
    ...omit(idle, ["tab"]),
    seconds: numOr(idle.seconds, 300),
    camera_seconds: numOr(idle.camera_seconds, 600),
    ...(typeof idle.tab === "string" ? { tab: idle.tab } : {}),
  };
}

export function normalize(raw: Yaml): CardConfig {
  const ui = yaml(raw.ui);
  const given = yaml(raw.background);
  const manifest = str(given.manifest) ?? str(raw.manifest);
  const lux = str(given.lux_entity);
  const cropped = crop(given.crop);
  const background: Background = {
    ...omit(given, ["manifest", "lux_entity", "crop"]),
    night: str(given.night) ?? "sun",
    lux_threshold: numOr(given.lux_threshold, 10),
    lux_day: numOr(given.lux_day, 100),
    night_brightness: numOr(given.night_brightness, 2.4),
    tdbu_delay: numOr(given.tdbu_delay, 1),
    ...(manifest !== undefined ? { manifest } : {}),
    ...(lux !== undefined ? { lux_entity: lux } : {}),
    ...(cropped !== undefined ? { crop: cropped } : {}),
  };
  const tabs: Tab[] = withIds(raw.tabs, "tabs").map((t) => {
    const id = t.id;
    const name = str(t.name) ?? id;
    const icon = str(t.icon);
    return {
      ...omit(t, ["icon"]),
      id,
      name: name || id,
      ...(icon !== undefined ? { icon } : {}),
      indicators: t.indicators === true,
      items: list(t.items)
        .map((it) => normItem(it, id))
        .filter((it): it is Item => it !== null),
    };
  });
  if (!tabs.length) throw new Error("No tabs configured");
  const w = raw.warnings;
  const warnings = yaml(w);
  const tabsUi = yaml(ui.tabs);
  const warnUi = yaml(ui.warnings);
  const height = str(ui.height);
  const ev = isYaml(raw.ev) ? raw.ev : null;
  const evWindow = ev ? str(ev.window) : undefined;
  const width = warnUi.width;
  const cars = ev ? list(ev.cars).filter(isYaml) : [];
  return {
    background,
    ui: {
      fit: ui.fit !== false,
      ...(height !== undefined ? { height } : {}),
      tabs: {
        ...tabsUi,
        display: str(tabsUi.display) ?? "icon",
        collapse: str(tabsUi.collapse) ?? "auto",
        position: position(tabsUi.position, "top-left"),
      },
      warnings: {
        ...warnUi,
        max: numOr(warnUi.max, 5),
        collapse: str(warnUi.collapse) ?? "auto",
        width: typeof width === "number" || typeof width === "string" ? width : 260,
        position: position(warnUi.position, "top-right"),
      },
      idle: idleUi(ui.idle),
      room_hide_motion: ui.room_hide_motion,
      room_hide_climate: ui.room_hide_climate,
      room_panel: ui.room_panel === "closed" ? "closed" : "open",
      icons: normIcons(ui.icons),
      ...(typeof ui.hold_to_press === "string" ? { hold_to_press: ui.hold_to_press } : {}),
      device_first: strings(ui.device_first),
      debug_taps: ui.debug_taps === true,
      show_position: ui.show_position === true,
      hide_unavailable_label: nonEmpty(ui.hide_unavailable_label),
    },
    warnings: {
      rules: (Array.isArray(w) ? list(w) : list(warnings.rules)).filter(isYaml),
      battery: source(warnings.battery, {
        below: 20,
        exclude_label: null,
        exclude_models: [],
        exclude_integrations: [],
        exclude: [],
      }),
      offline: source(warnings.offline, {
        after_minutes: 10,
        exclude_label: null,
        exclude_integrations: [],
        exclude: [],
      }),
      missing: !!warnings.missing,
      placed: source(warnings.placed, { after_minutes: 10 }),
      key_entities: stringsOr(warnings.key_entities),
    },
    tabs,
    windows: readWindows(raw.windows, {
      cars,
      ...(evWindow !== undefined ? { window: evWindow } : {}),
    }),
    controls: list(raw.controls).filter(isYaml),
    ev: ev
      ? {
          charger: isYaml(ev.charger) ? ev.charger : null,
          cars,
          prices: isYaml(ev.prices) ? ev.prices : null,
          title: nonEmpty(ev.title),
          picture: ev.picture,
          ...(evWindow !== undefined ? { window: evWindow } : {}),
        }
      : null,
    rooms: withIds(raw.rooms, "rooms").map((r) => {
      const id = r.id;
      return {
        ...r,
        id,
        items: list(r.items)
          .map((it) => (typeof it === "string" ? { entity: it } : it))
          .filter(isYaml)
          .map((it) => normItem({ ...it, at: it.room_at ?? it.at }, `room:${id}`, id))
          .filter((it): it is Item => it !== null),
      };
    }),
    music: normMusic(raw.music),
  };
}
