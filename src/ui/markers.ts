/**
 * The markers on the house: lights, entities, a room's climate, washers and dryers, motion
 * sensors; what a tap and a hold on one does, and how a thing is named.
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import { isYaml, or } from "../core/values.ts";
import type {
  ApplianceItem,
  ClimateItem,
  EntityItem,
  Item,
  LightItem,
  MotionItem,
} from "../config/card.ts";
import type { ActionConfig } from "../config/actions.ts";
import type { HassEntity } from "../core/hass.ts";
import { motionState } from "../model/motion.ts";
import {
  applianceView,
  deviceUses,
  itemName,
  latestOf,
  motionId,
  sinceText,
  toggleService,
} from "../model/markers.ts";
import type { HouseView } from "./card.ts";
import { answer, press } from "./press.ts";
import { paint } from "./lit.ts";
import type {
  AppMarker,
  ClimateMarker,
  EntityMarker,
  LightMarker,
  MotionMarker,
  Own,
} from "./types.ts";
import { t } from "../core/i18n.ts";

const TARGET = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12m0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4"/></svg>`;
const DROP = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11"/></svg>`;
const FLOOR = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 19h16v2H4zM7 3c1 1.5 1 3 0 4.5S6 10.5 7 12s1 3 0 4.5H9c1-1.5 1-3 0-4.5S8 9 9 7.5 10 4.5 9 3zm5 0c1 1.5 1 3 0 4.5s-1 3 0 4.5 1 3 0 4.5h2c1-1.5 1-3 0-4.5s-1-3 0-4.5 1-3 0-4.5zm5 0c1 1.5 1 3 0 4.5s-1 3 0 4.5 1 3 0 4.5h2c1-1.5 1-3 0-4.5s-1-3 0-4.5 1-3 0-4.5z"/></svg>`;
const FLAME = html`<svg class="fl" viewBox="0 0 24 24" fill="currentColor"><path d="M17.66 11.2c-.23-.3-.51-.56-.77-.82-.67-.6-1.43-1.03-2.07-1.66C13.33 7.26 13 4.85 13.95 3c-.95.23-1.78.75-2.49 1.32-2.59 2.08-3.61 5.75-2.39 8.9.04.1.08.2.08.33 0 .22-.15.42-.35.5-.23.1-.47.04-.66-.12a.58.58 0 0 1-.14-.17c-1.13-1.43-1.31-3.48-.55-5.12C5.78 10 4.87 12.3 5 14.47c.06.5.12 1 .29 1.5.14.6.41 1.2.71 1.73 1.08 1.73 2.95 2.97 4.96 3.22 2.14.27 4.43-.12 6.07-1.6 1.83-1.66 2.47-4.32 1.53-6.6l-.13-.26c-.21-.46-.77-1.26-.77-1.26z"/></svg>`;

/** How long a press lasts before it is a hold, in milliseconds. */
const HOLD_MS = 500;

/** A new element of a class, with its text. */
function part<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}

/** Runs the action on Enter. */
function onEnter(el: HTMLElement, action: () => void): void {
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") action();
  });
}

/**
 * The house's markers: lights, entities, climates, washers and dryers and motion sensors, what a
 * tap and a hold on one does, and how a thing is named.
 */
export class Markers {
  readonly #house: HouseView;
  /** Every light's marker, as built. */
  lights: LightMarker[] = [];
  /** Every entity's marker, as built. */
  entities: EntityMarker[] = [];
  /** Every climate's marker, as built. */
  climates: ClimateMarker[] = [];
  /** Every washer's and dryer's marker, as built. */
  appliances: AppMarker[] = [];
  /** Every motion sensor's marker, as built. */
  motions: MotionMarker[] = [];
  #usesFor: unknown;
  #uses = new Map<string, number>();

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Builds a light's marker. */
  buildLight(it: LightItem, own: Own): void {
    const h = this.#house;
    const b = own(document.createElement("button"));
    b.className += " ico";
    b.type = "button";
    h._at(b, it.at, it.compact_at);
    const si = h.icons.item(b, it.icon, "ceiling");
    this.bindTap(b, it.entity ?? "", it);
    h._world.appendChild(b);
    this.lights.push({ it, b, si, layer: h._m.lights.find((l) => l.entity === it.entity) });
  }

  /** Builds an entity's marker: its icon, its state, or both. */
  buildEntity(it: EntityItem, own: Own): void {
    const h = this.#house;
    const b = own(document.createElement("button"));
    b.className += " ent";
    b.type = "button";
    h._at(b, it.at, it.compact_at);
    const disp = typeof it.display === "string" && it.display ? it.display : "icon";
    b.classList.add("d-" + disp);
    const si = disp !== "state" ? h.icons.item(b, it.icon, "lamp") : null;
    const lb = part("span", "st");
    if (disp !== "icon") b.appendChild(lb);
    this.bindTap(b, it.entity ?? "", it);
    h._world.appendChild(b);
    this.entities.push({ it, b, si, lb });
  }

  /** Builds a room's climate marker: its temperature, and the target, humidity, floor and CO2 it has. */
  buildClimate(it: ClimateItem, own: Own): void {
    const h = this.#house;
    const tile = own(document.createElement("div"));
    tile.className += " tmp";
    tile.setAttribute("role", "button");
    tile.tabIndex = 0;
    h._at(tile, it.at, it.compact_at);
    const v = part("span", "v", "–");
    const tg = it.climate.length ? part("b", "tg", "–") : null;
    const hu = it.humidity.length ? part("b", "hu", "–") : null;
    const fo = it.floor.length ? part("b", "fo", "–") : null;
    const co = it.co2.length ? part("b", "co", "–") : null;
    const sub =
      tg || hu || fo || co
        ? html`<div class="sub">${tg ? html`<span title="${t("target")}">${TARGET}${tg}</span>` : nothing}${hu ? html`<span title="${t("humidity")}">${DROP}${hu}</span>` : nothing}${fo ? html`<span title="${t("floor")}">${FLOOR}${fo}</span>` : nothing}${co ? html`<span title="CO2" class="co2r"><i>CO₂</i>${co}</span>` : nothing}</div>`
        : nothing;
    paint(tile, html`<div class="main">${FLAME}${v}</div>${sub}`);
    // a tap: its window, unless tap_action says otherwise
    const open = (): void => {
      if (it.tap_action)
        this.run(tile, or(it.climate[0], it.temperature[0]), it, it.tap_action, "tap");
      else void h.windows.openClimate(it);
    };
    tile.addEventListener("click", open);
    onEnter(tile, open);
    h._world.appendChild(tile);
    this.climates.push({ it, t: tile, v, tg, hu, fo, co });
  }

  /** Builds a washer's or a dryer's marker, which opens its window. */
  buildAppliance(it: ApplianceItem, own: Own): void {
    const h = this.#house;
    const t = own(document.createElement("div"));
    t.className += " tmp app";
    t.setAttribute("role", "button");
    t.tabIndex = 0;
    h._at(t, it.at, it.compact_at);
    const ai = part("span", "ai");
    const v = part("span", "v", "–");
    const ph = part("span", "ph");
    const tl = part("span", "tl");
    paint(t, html`<div class="main">${ai}${v}</div><div class="sub">${ph}${tl}</div>`);
    h.icons.draw(ai, or(it.icon, h.icons.of(it.kind === "dryer" ? "dryer" : "washer")));
    const open = (): void => {
      if (it.window) void h.windows.openNamed(it.window, it.entity);
      else h.device.open(it.entity);
    };
    t.addEventListener("click", open);
    onEnter(t, open);
    h._world.appendChild(t);
    this.appliances.push({ it, t, v, ph, tl });
  }

  /** Draws every washer's and dryer's marker as Home Assistant has them now. */
  drawAppliances(): void {
    const h = this.#house._hass;
    if (!h) return;
    for (const { it, t, v, ph, tl } of this.appliances) {
      const now = applianceView(it, h, Date.now());
      v.textContent = now.value;
      ph.textContent = now.phase;
      tl.textContent = now.ready;
      tl.hidden = !tl.textContent;
      ph.hidden = !ph.textContent;
      t.classList.toggle("running", now.running);
      t.classList.toggle("done", now.done);
      t.classList.toggle("unavailable", now.down);
      t.title = [or(it.name, this.name(it)), v.textContent, ph.textContent]
        .filter(Boolean)
        .join(" · ");
    }
  }

  /** Builds a motion sensor's marker. */
  buildMotion(mo: MotionItem, own: Own): void {
    const h = this.#house;
    const el = own(document.createElement("div"));
    el.className += " mot";
    h._at(el, mo.at, mo.compact_at);
    const t = part("span", "t");
    paint(el, html`<div class="d"></div>${t}`);
    const id = motionId(mo);
    // a tap: its window; a hold: Home Assistant's dialog; unless tap_action or hold_action say otherwise
    press(
      h,
      el,
      () => {
        if (mo.tap_action) this.run(el, id, mo, mo.tap_action, "tap");
        else void h.windows.openMotion(mo);
      },
      () => {
        if (mo.hold_action) this.run(el, id, mo, mo.hold_action, "hold");
        else h._moreInfo(id);
      },
    );
    h._world.appendChild(el);
    this.motions.push({ mo, el, t });
  }

  /** Draws every motion sensor's marker as Home Assistant has it now. */
  drawMotion(): void {
    const hass = this.#house._hass;
    if (!hass) return;
    const now = Date.now();
    for (const { mo, el, t } of this.motions) {
      const s = motionState(mo, hass, now);
      el.classList.toggle("occ", s.occ);
      el.classList.toggle("mov", s.mov);
      el.classList.toggle("unavailable", s.unavailable);
      if (t.textContent !== s.text) t.textContent = s.text;
      el.title = this.name(mo);
    }
  }

  /**
   * Makes an element do what an item's tap and hold say: by default a tap toggles the entity and
   * a hold opens it.
   */
  bindTap(el: HTMLElement, entityId: string, it: Partial<Item> = {}): void {
    const h = this.#house;
    const tapAction = it.tap_action;
    const holdAction = it.hold_action;
    if (tapAction?.action === "none" && !holdAction) {
      // Only shown: no tap and no hold, as its dialog could turn it off.
      el.classList.add("notap");
      el.tabIndex = -1;
      el.setAttribute("aria-disabled", "true");
      return;
    }
    if (tapAction?.action === "turn-on") {
      // Nothing here may turn it off, so never Home Assistant's own dialog.
      const look = (): void => {
        if (it.window) void h.windows.openNamed(it.window, entityId);
        else if (it.history) void h.windows.openHistory(entityId, it, true);
        else h.device.open(entityId, { readOnly: true });
      };
      const go = (): void => {
        const st = h._hass?.states[entityId];
        if (st?.state === "off") {
          h._svc("homeassistant", "turn_on", { entity_id: entityId });
          answer(h, el);
        } else if (st) look();
      };
      press(h, el, go, look);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      });
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    let down = false;
    // Read when used, as what a marker does can be changed while it is shown.
    const tap = (): void => {
      if (it.tap_action) this.run(el, entityId, it, it.tap_action, "tap");
      else this.toggle(entityId);
    };
    const hold = (): void => {
      if (it.hold_action) this.run(el, entityId, it, it.hold_action, "hold");
      else if (it.history) void h.windows.openHistory(entityId, it, false);
      else h._moreInfo(entityId);
    };
    el.addEventListener("pointerdown", () => {
      down = true;
      held = false;
      timer = setTimeout(() => {
        held = true;
        hold();
      }, HOLD_MS);
    });
    el.addEventListener("pointerup", (e) => {
      clearTimeout(timer);
      if (down && !held) tap();
      down = false;
      e.preventDefault();
    });
    el.addEventListener("pointerleave", () => {
      clearTimeout(timer);
      down = false;
    });
    el.addEventListener("pointercancel", () => {
      clearTimeout(timer);
      down = false;
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        tap();
      }
    });
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
  }

  /** Carries out a tap's or a hold's action: the card's own here, Home Assistant's by Home Assistant. */
  run(
    el: HTMLElement,
    entityId: string | undefined,
    it: Partial<Item>,
    action: ActionConfig,
    kind: "tap" | "hold",
  ): void {
    const h = this.#house;
    switch (action.action) {
      case "none":
        return;
      case "more-info":
        h._moreInfo(typeof action.entity === "string" ? action.entity : entityId);
        return;
      case "device-page":
        if (entityId) h.device.page(entityId);
        return;
      case "device":
        if (!entityId) return;
        if (it.history) void h.windows.openHistory(entityId, it, false);
        else h.device.open(entityId);
        return;
      case "window":
        void h.windows.openNamed(String(it.window), entityId);
        return;
      case "media": {
        const media = h._config.rooms.find((r) => r.id === it._room)?.media;
        h.media.open(isYaml(media) ? media : undefined);
        return;
      }
      case "turn-on":
        if (entityId && h._hass?.states[entityId]?.state === "off")
          h._svc("homeassistant", "turn_on", { entity_id: entityId });
        return;
      default:
        // Home Assistant's own actions are carried out by Home Assistant, as on its own cards.
        el.dispatchEvent(
          new CustomEvent("hass-action", {
            bubbles: true,
            composed: true,
            detail: { config: { entity: entityId, [`${kind}_action`]: action }, action: kind },
          }),
        );
    }
  }

  /** Switches an entity that can be switched, and opens Home Assistant's dialog of any other. */
  toggle(id: string): void {
    const h = this.#house;
    const s = toggleService(id, h._hass);
    if (s) h._svc(s.domain, s.service, { entity_id: id });
    else h._moreInfo(id);
  }

  /** A thing's name: its own, else its room's area for a climate, else its device's or its entity's. */
  name(it: Item): string {
    return itemName(it, this.#house._hass, (d) => this.deviceUses(d));
  }

  /** How many things on the plan use a device. */
  deviceUses(dev: string): number {
    const h = this.#house;
    const hass = h._hass;
    if (!hass) return 0;
    // Counted again only when Home Assistant's registry of entities changes.
    if (this.#usesFor !== hass.entities) {
      this.#usesFor = hass.entities;
      this.#uses = deviceUses(h._config.tabs, hass);
    }
    return this.#uses.get(dev) ?? 0;
  }

  /** How long an entity, or an entity's id, has been in its state, in words. */
  since(s: HassEntity | string | null | undefined): string {
    const hass = this.#house._hass;
    const st = typeof s === "string" ? hass?.states[s] : (s ?? undefined);
    return sinceText(st, hass?.locale, Date.now());
  }

  /** How long the entity of a list that changed last has been in its state, in words. */
  sinceOf(ids: readonly string[]): string {
    return this.since(latestOf(ids, this.#house._hass));
  }

  /** The item of the marker shown for an entity, if any. */
  itemOf(entityId: string): Item | undefined {
    return this.#house._els.find(({ el }) => el._hv?.entity === entityId)?.el._hv;
  }
}
