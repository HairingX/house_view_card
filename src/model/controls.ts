/**
 * The controls in the card's corners: whether one can be shown, what each of its actions does on
 * each side of the house, the service calls that come of it, and where its panel goes.
 *
 * @packageDocumentation
 */

import type { HassEntity } from "../core/hass.ts";
import { domainOf } from "../core/hass.ts";
import { isYaml, list, listOf, or, str, text, yaml, type Yaml } from "../core/values.ts";
import { warn } from "../core/log.ts";
import { t, type TextKey } from "../core/i18n.ts";

/** Why a control cannot be shown: it has no actions, or it is a compass with no sides. */
export type ControlProblem = "actions" | "targets";

/** Why the control cannot be shown, or null when it can. A heating history needs no actions. */
export function controlProblem(ctl: Yaml): ControlProblem | null {
  const hist = ctl.type === "history";
  if (!hist && (!Array.isArray(ctl.actions) || !ctl.actions.length)) return "actions";
  if (isCompass(ctl) && !ctl.targets) return "targets";
  return null;
}

/** Whether the control is a compass: actions for each side of the house. */
export function isCompass(ctl: Yaml): boolean {
  return or(ctl.type, "compass") === "compass";
}

/** The control's name, as the YAML gives it; empty when it has none. */
export function controlName(ctl: Yaml): string {
  return ctl.name ? text(ctl.name) : "";
}

/** The words the card names a `do:` with: open, close, on, off, toggle, stop, a position or a brightness. */
const DO_NAMES: Readonly<Record<string, TextKey>> = {
  open: "openAction",
  close: "closeAction",
  on: "turnOnAction",
  off: "turnOffAction",
  toggle: "toggleAction",
  stop: "stopAction",
};

/** The card's own name of what a `do:` does, or undefined for one it does not know. */
export function doName(value: unknown): string | undefined {
  if (typeof value === "string") {
    const key = DO_NAMES[value];
    return key && t(key);
  }
  const o = yaml(value);
  if (typeof o.position === "number") return t("percentOpen", { p: o.position });
  if (typeof o.brightness === "number") return t("brightnessAction", { p: o.brightness });
  return undefined;
}

/** The control's actions. */
export function controlActions(ctl: Yaml): Yaml[] {
  return list(ctl.actions).map(yaml);
}

/** Whether the control shows on the tab: on every tab when it names none. */
export function controlShown(ctl: Yaml, mode: string | undefined): boolean {
  const tabs = ctl.tab;
  return !tabs || list(tabs).includes(mode);
}

/** The corner a control sits in: top or bottom, and left, center or right. */
export function controlCorner(position: string): [string, string] {
  if (!position.includes("-")) return [position, "center"];
  const [v = "", h = ""] = position.split("-");
  return [v, h];
}

function sideKey(side: unknown): string | null {
  if (typeof side === "string") return side;
  return side ? text(side) : null;
}

/**
 * The items an action runs on a side, or the action's own items when there is no side. A side's
 * entry can be the same as another action's (`same_as`), another action's list run as this
 * action (`same_list_as`) or other sides' together (`from`); an entity alone runs as the action.
 */
export function controlItems(ctl: Yaml, side: string | null, act: Yaml, depth = 0): unknown[] {
  if (depth > 5) return [];
  const v = side ? yaml(yaml(ctl.targets)[side])[String(act.id)] : act.items;
  if (v === undefined || v === null) return [];
  if (isYaml(v)) {
    if (v.same_as) {
      const a = controlActions(ctl).find((x) => x.id === v.same_as);
      return a ? controlItems(ctl, side, a, depth + 1) : [];
    }
    if (v.same_list_as) {
      const a = controlActions(ctl).find((x) => x.id === v.same_list_as);
      return a ? controlItems(ctl, side, { ...a, do: act.do }, depth + 1) : [];
    }
    if (v.from) {
      return list(v.from).flatMap((sd) => controlItems(ctl, sideKey(sd), act, depth + 1));
    }
  }
  return list(v).map((it) => {
    if (typeof it === "string") return { entity: it, do: act.do };
    if (isYaml(it) && it.entity && !it.do) return { ...it, do: act.do };
    return it;
  });
}

/** The entity an item is for, or undefined. */
export function itemEntity(it: unknown): string | undefined {
  return typeof it === "string" ? it : isYaml(it) ? str(it.entity) : undefined;
}

/** A step of running items: a delay, or a call to a service. */
export type Step =
  | { readonly kind: "delay"; readonly ms: number }
  | {
      readonly kind: "call";
      readonly domain: string;
      readonly service: string;
      readonly data: Yaml;
    };

interface Call {
  readonly domain: string;
  readonly service: string;
  readonly data: Yaml;
  readonly ids: string[];
}

/**
 * The steps that run the items, in order: the same service with the same data for several
 * entities is one call, up to the next delay or action. An item with nothing to do is said in the
 * console and left out.
 */
export function* controlSteps(items: readonly unknown[]): Generator<Step, void, undefined> {
  let calls = new Map<string, Call>();
  function* flush(): Generator<Step, void, undefined> {
    for (const c of calls.values())
      yield {
        kind: "call",
        domain: c.domain,
        service: c.service,
        data: { ...c.data, entity_id: c.ids.length === 1 ? c.ids[0] : c.ids },
      };
    calls = new Map();
  }
  const add = (domain: string, service: string, data: Yaml, id: string): void => {
    const k = `${domain}.${service}${JSON.stringify(data)}`;
    const c = calls.get(k) ?? { domain, service, data, ids: [] };
    c.ids.push(id);
    calls.set(k, c);
  };
  for (const it of items) {
    if (isYaml(it) && "delay" in it) {
      yield* flush();
      yield { kind: "delay", ms: (Number(it.delay) || 0) * 1000 };
      continue;
    }
    if (isYaml(it) && it.action) {
      yield* flush();
      const [domain = "", service = ""] = text(it.action).split(".");
      yield { kind: "call", domain, service, data: { ...yaml(it.data), ...yaml(it.target) } };
      continue;
    }
    const id = itemEntity(it);
    if (!id) continue;
    const dom = domainOf(id);
    const v = isYaml(it) ? it.do : undefined;
    const o: Record<string, unknown> =
      v !== null && typeof v === "object"
        ? Object.fromEntries(Object.entries(v))
        : { [String(v)]: true };
    if (dom === "scene" || dom === "script") {
      add(dom, "turn_on", {}, id);
      continue;
    }
    if (dom === "automation") {
      add(dom, "trigger", {}, id);
      continue;
    }
    if (!v) {
      warn(`controls: ${id} has no do:`);
      continue;
    }
    if (dom === "cover") {
      if ("position" in o) add("cover", "set_cover_position", { position: o.position }, id);
      else if (o.open || o.on) add("cover", "open_cover", {}, id);
      else if (o.close || o.off) add("cover", "close_cover", {}, id);
      else if (o.toggle) add("cover", "toggle", {}, id);
      else if (o.stop) add("cover", "stop_cover", {}, id);
      continue;
    }
    if ("brightness" in o) {
      if (dom === "light") add("light", "turn_on", { brightness_pct: o.brightness }, id);
      continue;
    }
    if (o.on || o.open) add("homeassistant", "turn_on", {}, id);
    else if (o.off || o.close) add("homeassistant", "turn_off", {}, id);
    else if (o.toggle) add("homeassistant", "toggle", {}, id);
  }
  yield* flush();
}

/**
 * The curtains a side's actions move: those its items name, and those a scene among them sets.
 * `all` is every side's.
 */
export function controlCovers(
  ctl: Yaml,
  side: string,
  states: Readonly<Record<string, HassEntity>>,
): Set<string> {
  const ids = new Set<string>();
  const sides = side === "all" ? Object.keys(yaml(ctl.targets)) : [side];
  for (const d of sides)
    for (const a of controlActions(ctl))
      for (const it of controlItems(ctl, d, a)) {
        const id = itemEntity(it);
        if (!id) continue;
        if (id.startsWith("cover.")) ids.add(id);
        else if (id.startsWith("scene."))
          for (const x of listOf(states[id]?.attributes.entity_id))
            if (String(x).startsWith("cover.")) ids.add(String(x));
      }
  return ids;
}

/** The sides of the house a compass knows, each as the way it faces on the plan. */
const SIDE_VECTORS: Readonly<Record<string, readonly [number, number]>> = {
  north: [0, 1],
  south: [0, -1],
  east: [1, 0],
  west: [-1, 0],
};

/** The way a side of the house faces, or undefined for a side the compass does not know. */
export function sideVector(side: string): readonly [number, number] | undefined {
  return Object.hasOwn(SIDE_VECTORS, side) ? SIDE_VECTORS[side] : undefined;
}

/** The way the sun is, from its azimuth in degrees. */
export function sunVector(azimuth: number): [number, number] {
  const a = (azimuth * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
}

/** The radius of the compass's ring, in hundredths of its size. */
export const RING_R = 39;

/** A place on the compass at an angle and a distance from its middle, in hundredths. */
export function ringPoint(angle: number, r = RING_R): [number, number] {
  return [50 + Math.cos(angle) * r, 50 + Math.sin(angle) * r];
}

/** The arc that marks the side facing an angle on the compass's ring. */
export function sideArc(angle: number): string {
  const [x1, y1] = ringPoint(angle - 0.6);
  const [x2, y2] = ringPoint(angle + 0.6);
  const r = String(RING_R);
  return `M${String(x1)} ${String(y1)} A${r} ${r} 0 0 1 ${String(x2)} ${String(y2)}`;
}

/** The arc that marks every side: the whole ring. */
export function ringArc(): string {
  const r = String(RING_R);
  const a = String(50 - RING_R);
  const b = String(50 + RING_R);
  return `M${a} 50 A${r} ${r} 0 1 1 ${b} 50 A${r} ${r} 0 1 1 ${a} 50`;
}

const SIDE_NAMES: Readonly<Record<string, TextKey | undefined>> = {
  north: "sideNorth",
  south: "sideSouth",
  east: "sideEast",
  west: "sideWest",
};

/** A side of the house in words. */
export function sideName(side: string): string {
  const key = Object.hasOwn(SIDE_NAMES, side) ? SIDE_NAMES[side] : undefined;
  return key ? t(key) : t("sideOther", { side: `${side.charAt(0).toUpperCase()}${side.slice(1)}` });
}

/** What a compass panel says it acts on: a side and how many of the control's things are there. */
export function targetText(name: string, side: string, n: number): string {
  const what = name.toLowerCase();
  if (side === "all")
    return (n > 1 ? t("targetAllCount", { n, what }) : t("targetAll", { what })).trim();
  // English says one of a name in the plural without its s; other languages keep the name.
  const cnt = !n
    ? ""
    : what
      ? t("targetCount", { n, what, one: what.replace(/s$/, "") })
      : t("targetItems", { n });
  return cnt ? `${sideName(side)} · ${cnt}` : sideName(side);
}

/** A width and a height. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * Where a control's panel goes: by its button on a card the house fills, else along the side or
 * the bottom, where the house leaves more room.
 */
export function panelKind(compact: boolean | undefined, card: Size, stage: Size): string {
  if (!compact) return "pop";
  return card.width - stage.width > card.height - stage.height ? "side" : "bottom";
}

/** A box on the screen: its left, right, top and bottom. */
export interface Box {
  readonly l: number;
  readonly r: number;
  readonly t: number;
  readonly b: number;
}

/** A rectangle on the screen, as `getBoundingClientRect` gives it. */
export interface Rect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const WAYS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
];

/**
 * How far the house slides so that nothing picked out is under the panel: none when nothing is,
 * else the shortest way that keeps all of it on the card, or the shortest way at all.
 */
export function slideAway(panel: Box, picked: readonly Box[], card: Rect): [number, number] {
  const under = (dx: number, dy: number): Box[] =>
    picked.filter(
      (r) => r.r + dx > panel.l && r.l + dx < panel.r && r.b + dy > panel.t && r.t + dy < panel.b,
    );
  if (!under(0, 0).length) return [0, 0];
  const ways = WAYS.map(([ux, uy]) => {
    let s = 0;
    for (let i = 0; i < 12; i++) {
      const u = under(ux * s, uy * s);
      if (!u.length) break;
      s +=
        Math.max(
          ...u.map((r) =>
            ux > 0
              ? panel.r - r.l - s
              : ux < 0
                ? r.r - s - panel.l
                : uy < 0
                  ? r.b - s - panel.t
                  : panel.b - r.t - s,
          ),
        ) + 1;
    }
    const fits =
      !under(ux * s, uy * s).length &&
      picked.every(
        (r) =>
          r.l + ux * s >= card.left &&
          r.r + ux * s <= card.right &&
          r.t + uy * s >= card.top &&
          r.b + uy * s <= card.bottom,
      );
    const d: [number, number] = [ux * s, uy * s];
    return { d, s, fits };
  });
  // The first of the best, as a stable sort by fitting, then by distance, puts it first.
  return ways.reduce((best, w) =>
    (Number(w.fits) - Number(best.fits) || best.s - w.s) > 0 ? w : best,
  ).d;
}
