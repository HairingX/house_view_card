/**
 * What every part of a window put together in the YAML uses: the state of Home Assistant, numbers
 * and values as it words them, its conditions, labels and pictures.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { attr, type Hass, type HassEntity } from "../../core/hass.ts";
import { inCelsius } from "../../model/units.ts";
import { isYaml, or, type Yaml } from "../../core/values.ts";
import type { EntityRow, WindowPane, WindowTab } from "../../config/windows.ts";
import {
  agoText,
  holds,
  holdsKnown,
  optionText,
  splitValue,
  truthy,
  type ConditionEnv,
} from "../../model/windows.ts";
import type { HouseView } from "../card.ts";
import { paint } from "../lit.ts";
import { warn } from "../../core/log.ts";

/** What a part draws again on every update. */
export type Draw = () => void;

/**
 * A hero or a block the card adds of its own: it builds itself in its element from its YAML and
 * returns what draws it on every update, or nothing when it draws only once. The last argument is
 * what holds it: the window or the tab.
 */
export type Part = (c: Ctx, el: HTMLElement, x: Yaml, w: WindowPane) => Draw | null | undefined;

/** What a tab says beside its title: its dot's class ('' a grey dot, 'none' none) and a value. */
export type Badge = (
  c: Ctx,
  tab: WindowTab,
) => readonly [string | null | undefined, string] | null | undefined;

/** Parts the card adds of its own: heroes, blocks, and badges. */
export interface Parts {
  readonly heroes?: Readonly<Record<string, Part>>;
  readonly blocks?: Readonly<Record<string, Part>>;
  readonly badges?: Readonly<Record<string, Badge>>;
}

/** What every part of a window uses. */
export interface Ctx {
  readonly card: HouseView;
  readonly h: () => Hass;
  /** The language to word numbers and times in. */
  readonly L: () => string | never[];
  /** Whether times are in 12 hours, by the user's profile; undefined for the language's own. */
  readonly hour12: () => boolean | undefined;
  readonly st: (id: unknown) => HassEntity | undefined;
  /** An entity's state as a number, NaN when it is none. */
  readonly num: (id: unknown) => number;
  /** A number in the user's language, with as many decimals; '–' for none. */
  readonly nf: (v: number, dg?: number) => string;
  readonly on: (id: unknown) => boolean;
  /** Whether an entity has a state that means something. */
  readonly ok: (id: unknown) => boolean;
  /** Sets an element's text, only when it changed. */
  readonly set: (el: Element | null | undefined, t: unknown) => void;
  /** An entity's state as Home Assistant words it. */
  readonly fmt: (id: unknown) => string;
  /** An entity's value split into its number and its unit. */
  readonly val: (id: unknown, p?: unknown) => [string, string];
  /** A time as how long ago it was, or when it will be. */
  readonly ago: (iso: unknown) => string;
  /** A timestamp's state as how long ago it was, or when it will be; anything else as Home Assistant words it. */
  readonly show: (id: unknown) => string;
  /** A row's label: its own, else its entity's name, else its entity. */
  readonly label: (x: EntityRow) => string;
  /** Whether conditions hold; none given is the default. */
  readonly holds: (q: unknown, dflt: boolean) => boolean;
  /** Whether conditions hold; null where what they hang on cannot be read. None do not hold. */
  readonly known: (q: unknown) => boolean | null;
  /** Sets what draws every part again. */
  readonly onChange: (f: Draw) => void;
  /** Draws every part again, now. */
  readonly redraw: () => void;
  /** Stops what the window listens to: the templates of its conditions. */
  readonly done: () => void;
}

/** A value as text, as `String` makes it. */
export const text = (v: unknown): string => String(v);

/** The element a selector finds in markup the code built itself. */
export function pick(root: ParentNode, sel: string): HTMLElement {
  const found: Element | null = root.querySelector(sel);
  return found as HTMLElement;
}

/** The button a selector finds in markup the code built itself. */
export function pickButton(root: ParentNode, sel: string): HTMLButtonElement {
  const found: Element | null = root.querySelector(sel);
  return found as HTMLButtonElement;
}

/** The SVG element a selector finds in a drawing the code built itself. */
export function pickSvg(root: ParentNode, sel: string): SVGElement {
  const found: Element | null = root.querySelector(sel);
  return found as SVGElement;
}

/** A chevron at the end of a row. */
export const CHEV = html`<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>`;

const isUrl = (v: string): boolean => /^(\/|https?:\/\/|data:image\/)/.test(v);

/** Whether a value from the YAML is written as an entity id. */
export const isEnt = (v: unknown): v is string => /^[a-z_]+\.[a-z0-9_]+$/.test(String(v));

/**
 * A picture, wherever an icon or image is set: an icon (`mdi:x`), an image (`/local/x.png`,
 * `https://...`), a brand's logo, a tinted icon, or an entity: its picture, else its own icon.
 * Entities and logos are filled in on every update.
 */
export function pic(v: unknown, cls = ""): TemplateResult | typeof nothing {
  if (!v) return nothing;
  const s = text(v);
  if (isUrl(s)) return html`<img class="wpic ${cls}" src=${s} alt="">`;
  if (s.startsWith("brand:")) return html`<img class="wpic ${cls}" data-brand=${s} alt="">`;
  if (/^tint:./.test(s))
    return html`<span class="wpic pic tint ${cls}" data-tint=${s.slice(5)}></span>`;
  if (isEnt(s)) return html`<span class="wpe ${cls}" data-pe=${s}></span>`;
  return html`<ha-icon class="${cls}" icon=${s}></ha-icon>`;
}

/** Fills in the pictures of entities and the logos in a window. */
export function fillPics(c: Ctx, root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLImageElement>("img[data-brand]"))
    c.card.icons.brandImg(el);
  for (const el of root.querySelectorAll<HTMLElement>("[data-tint]")) c.card.icons.tint(el);
  for (const el of root.querySelectorAll<HTMLElement>("[data-pe]")) {
    const s = c.st(el.dataset.pe);
    const src = attr(s, "entity_picture");
    const ic = attr(s, "icon");
    const key = text(or(src, or(ic, "")));
    if (el.dataset.k === key) continue;
    el.dataset.k = key;
    paint(
      el,
      src
        ? html`<img class="wpic" src=${text(src)} alt="">`
        : html`<ha-icon icon=${text(or(ic, c.card.icons.of("no_icon")))}></ha-icon>`,
    );
  }
}

interface Template {
  v: boolean;
  unsub?: () => Promise<void> | void;
}

/** What every part of a window on this card uses. */
export function kit(card: HouseView): Ctx {
  const h = (): Hass => {
    const hass = card._hass;
    if (!hass) throw new Error("house-view-card: a window without Home Assistant");
    return hass;
  };
  const L = (): string | never[] => or(h().locale?.language, []);
  // a time as Home Assistant is set to show it: 12 or 24 hours, else as its language does
  const hour12 = (): boolean | undefined => {
    const f = h().locale?.time_format;
    return f === "12" ? true : f === "24" ? false : undefined;
  };
  const st = (id: unknown): HassEntity | undefined =>
    typeof id === "string" && id ? h().states[id] : undefined;
  const num = (id: unknown): number => {
    const v = parseFloat(String(st(id)?.state));
    return Number.isFinite(v) ? v : NaN;
  };
  const nf = (v: number, dg = 0): string =>
    Number.isFinite(v)
      ? v.toLocaleString(L(), { maximumFractionDigits: dg, minimumFractionDigits: dg })
      : "–";
  const on = (id: unknown): boolean => st(id)?.state === "on";
  const ok = (id: unknown): boolean => {
    const s = st(id)?.state;
    return s != null && !["unknown", "unavailable", ""].includes(s);
  };
  const set = (el: Element | null | undefined, t: unknown): void => {
    const v = t == null ? "" : text(t);
    if (el && el.textContent !== v) el.textContent = v;
  };
  const fmt = (id: unknown): string => card._fmt(typeof id === "string" ? id : null, "–");
  const val = (id: unknown, p?: unknown): [string, string] =>
    splitValue(st(id), p, nf, () => fmt(id));
  const ago = (iso: unknown): string => agoText(iso, Date.now(), L(), hour12());
  const show = (id: unknown): string => {
    const s = st(id);
    return s?.attributes.device_class === "timestamp" ? ago(s.state) : fmt(id);
  };
  const label = (x: EntityRow): string => {
    const l = x.label ?? attr(st(x.entity), "friendly_name") ?? x.entity;
    return l == null ? "" : text(l);
  };
  // a template condition is worked out by Home Assistant, as on its own dashboards, which tells
  // again when it changes
  const warned = new Set<string>();
  const tmpl = new Map<string, Template>();
  let redraw: Draw | null = null;
  let closed = false;
  const template = (tpl: string): boolean => {
    // nothing would end a subscription made after the window has closed
    if (closed) return false;
    let t = tmpl.get(tpl);
    if (!t) {
      const entry: Template = { v: false };
      t = entry;
      tmpl.set(tpl, entry);
      void card._hass?.connection
        ?.subscribeMessage(
          (r) => {
            const b = truthy(isYaml(r) ? r.result : undefined);
            if (b !== entry.v) {
              entry.v = b;
              redraw?.();
            }
          },
          { type: "render_template", template: tpl, variables: { user: h().user?.name } },
        )
        .then((u) => {
          // the window may have closed before Home Assistant answered
          if (tmpl.get(tpl) === entry) entry.unsub = u;
          else void u();
        })
        .catch((e: unknown) => {
          warn("windows: a template condition failed", e);
        });
    }
    return t.v;
  };
  const env = (): ConditionEnv => ({
    states: h().states,
    user: h().user?.id,
    now: Date.now(),
    media: (q) => window.matchMedia(q).matches,
    template,
    unsupported: (type, q) => {
      if (warned.has(type)) return;
      warned.add(type);
      warn(`windows: the ${type} condition is not supported`, q);
    },
  });
  const done = (): void => {
    closed = true;
    for (const t of tmpl.values()) void t.unsub?.();
    tmpl.clear();
  };
  return {
    card,
    h,
    L,
    hour12,
    st,
    num,
    nf,
    on,
    ok,
    set,
    fmt,
    val,
    ago,
    show,
    label,
    holds: (q, dflt) => holds(q, dflt, env()),
    known: (q) => holdsKnown(q, env()),
    onChange: (f) => {
      redraw = f;
    },
    redraw: () => redraw?.(),
    done,
  };
}

/** A temperature in °C, from its entity's unit, else the one Home Assistant shows. */
export function celsius(c: Ctx, v: number, id: unknown): number {
  const a = c.st(id)?.attributes ?? {};
  return inCelsius(
    v,
    a.unit_of_measurement ?? a.temperature_unit ?? c.h().config?.unit_system?.temperature,
  );
}

let ids = 0;

/** An id for a part of a drawing that no other drawing has: ids are shared by the whole window. */
export function newId(): string {
  ids += 1;
  return `hv${String(ids)}`;
}

/** Opens a room's own window (its climate marker's), else Home Assistant's dialog. */
export function openClimate(c: Ctx, id: string): void {
  const { card } = c;
  const m = card.markers.climates.find((k) => k.it.climate.includes(id));
  if (m && !m.it.window && m.it.tap_action?.action !== "more-info") {
    card.windows.drill();
    void card.windows.openClimate(m.it, String(m.it.climate.indexOf(id)));
    return;
  }
  card._moreInfo(id);
}

/**
 * Whether a rule holds: its own entity does (`state`, `state_not`, `above`, `below`; on by
 * default), and all its conditions do.
 */
export function ruleHolds(c: Ctx, x: Yaml): boolean {
  const own = {
    entity: x.entity,
    state: x.state,
    state_not: x.state_not,
    above: x.above,
    below: x.below,
  };
  return (x.entity ? c.holds(own, false) : true) && c.holds(x.conditions, true);
}

/** A choice as Home Assistant's translation words it, else readable; a number as it is. */
export function optText(c: Ctx, id: unknown, v: string): string {
  let f: string | undefined;
  try {
    const s = c.st(id);
    f = s ? c.h().formatEntityState?.(s, v) : undefined;
  } catch {
    // an older Home Assistant, or one that cannot word it
    f = undefined;
  }
  return optionText(v, f);
}
