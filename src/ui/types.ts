/**
 * What the card builds and keeps while it runs: the house pack's manifest, the rooms with their
 * pictures, and the records of the markers it draws.
 *
 * @packageDocumentation
 */

import type { Hass, HassEntity } from "../core/hass.ts";
import type { Point, Yaml } from "../core/values.ts";
import type {
  ApplianceItem,
  ClimateItem,
  CameraItem,
  CoverItem,
  CoverRoomItem,
  EntityItem,
  EvItem,
  Item,
  LightItem,
  MotionItem,
  RoomConfig,
  WasteItem,
} from "../config/card.ts";
import type { ManifestLight, RoomPack } from "../config/manifest.ts";

export type { Manifest, ManifestLight, RoomPack } from "../config/manifest.ts";

/** A room's pictures, laid over the plan while it is open. */
export interface RoomImages {
  readonly box: HTMLElement;
  readonly di: HTMLImageElement;
  /** Each picture and what it shows, fetched when the room is first wanted. */
  readonly srcs: [HTMLImageElement, string][];
  loaded?: boolean;
}

/** A room as the card has it: its configuration, its outline and its house pack. */
export interface Room extends RoomConfig {
  readonly outline: readonly Point[];
  readonly crop?: readonly number[] | undefined;
  readonly pack: RoomPack;
  imgs?: RoomImages;
  /** The room's outline on the plan, on screen, when it last opened. */
  _planPts?: Point[];
}

/** An element the card places on the house, with what it shows. */
export interface MarkerEl extends HTMLElement {
  /** The item it draws. */
  _hv?: Item;
  /** Where it is on a tablet and on a phone. */
  _hvAt?: readonly [Point, Point];
  /** Its place on the plan while a room's own picture shows it elsewhere. */
  _plan?: readonly [string, string] | null;
  /** Its place in the room's own picture. */
  _ra?: Point | null;
  /** The room whose own item it is. */
  _roomItem?: string;
}

/** Home Assistant's `ha-state-icon`: the entity's own icon. */
export interface StateIcon extends HTMLElement {
  hass?: Hass | undefined;
  stateObj?: HassEntity | undefined;
}

/** A light's layer and its parts drawn over the house. */
export interface Glow {
  readonly l: ManifestLight;
  readonly parts: { img: HTMLImageElement; fid: string | null; cm: Element | null }[];
}

/** A soft glow for a light with no layer of its own. */
export interface SoftGlow {
  readonly it: LightItem;
  readonly g: HTMLElement;
}

/** A light's marker. */
export interface LightMarker {
  readonly it: LightItem;
  readonly b: MarkerEl;
  readonly si: StateIcon | null;
  readonly layer: ManifestLight | undefined;
}

/** Any entity's marker. */
export interface EntityMarker {
  readonly it: EntityItem;
  readonly b: MarkerEl;
  readonly si: StateIcon | null;
  readonly lb: HTMLElement;
}

/** A room's temperature tile. */
export interface ClimateMarker {
  readonly it: ClimateItem;
  readonly t: MarkerEl;
  readonly v: HTMLElement;
  readonly tg: HTMLElement | null;
  readonly hu: HTMLElement | null;
  readonly fo: HTMLElement | null;
  readonly co: HTMLElement | null;
}

/** A washer's or a dryer's tile. */
export interface AppMarker {
  readonly it: ApplianceItem;
  readonly t: MarkerEl;
  readonly v: HTMLElement;
  readonly ph: HTMLElement;
  readonly tl: HTMLElement;
}

/** The car's or the charger's marker. */
export interface EvMarker {
  readonly it: EvItem;
  readonly t: MarkerEl;
  readonly v: HTMLElement;
  readonly ph: HTMLElement | null;
}

/** A motion sensor's marker. */
export interface MotionMarker {
  readonly mo: MotionItem;
  readonly el: MarkerEl;
  readonly t: HTMLElement;
}

/** A camera's tile. */
export interface CamTile {
  readonly c: CameraItem;
  readonly t: MarkerEl;
}

/** The bins' chip. */
export interface WasteMarker {
  readonly it: WasteItem;
  readonly el: MarkerEl;
}

/** A garage door drawn over the picture. */
export interface Door {
  readonly svg: SVGSVGElement;
  readonly pg: SVGPolygonElement;
}

/** A curtain's marker. */
export interface CoverMarker {
  readonly c: CoverItem;
  readonly b: MarkerEl;
  readonly door: Door | null;
}

/** A room's curtains chip, with the chip once drawn. */
export type RoomChip = CoverRoomItem & { ch?: MarkerEl };

/** Every element that belongs to a tab, or to a room. */
export interface TabElement {
  readonly tab: string;
  readonly el: MarkerEl;
}

/** Puts an element on a tab: it shows only there. */
export type Own = <E extends Element>(el: E) => E & MarkerEl;

/** A control's button in a corner, and the control. */
export interface ControlFab {
  readonly ctl: Yaml;
  readonly fab: HTMLButtonElement;
  /** Where it sits: top or bottom, and left, center or right. */
  pos?: readonly [string, string];
}

/** The open action panel, or the heating history. */
export interface OpenPanel {
  readonly el: HTMLElement;
  readonly c: ControlFab;
  readonly heat?: boolean;
}

/** Where a finger went down last. */
export interface PointerDown {
  readonly x: number;
  readonly y: number;
  readonly t: number;
}

export type { Warning } from "../model/warnings.ts";

/** Room the house moves aside for a panel: on the left, or at the bottom. */
export interface UiPad {
  readonly left: number;
  readonly bottom: number;
}

// ---------- icons (icons.ts) ----------

/** Home Assistant's `ha-icon`, as far as it tells whether its picture loaded. */
export interface HaIcon extends HTMLElement {
  icon?: string;
  _path?: string;
  _legacy?: boolean;
}

/** Home Assistant's `ha-svg-icon`, which draws an icon's path. */
export interface HaSvgIcon extends HTMLElement {
  path?: string;
}

/** An entity's picture, filled in as its state changes. */
export interface PicEl extends HTMLElement {
  /** It has been on the page: once it is gone again it is forgotten. */
  _seen?: boolean;
}

// ---------- curtains (covers.ts) ----------

/** A curtain in a room's window, which can move together with the others selected. */
export interface CurtainPart {
  readonly c: CoverItem;
  readonly w: HTMLElement;
  /** Whether it was moved along with another and is yet to be sent. */
  moved: boolean;
  /** Shows the fabric going to [from, to]. */
  readonly show: (f: readonly [number, number]) => void;
  /** Moves its top (`a`) or bottom (`b`) edge to y, as the one dragged moves. */
  readonly edge: (k: string, y: number) => void;
  /** Where its fabric is going. */
  readonly cur: () => readonly [number, number];
  /** Draws it as Home Assistant has it. */
  readonly sync: () => void;
}
