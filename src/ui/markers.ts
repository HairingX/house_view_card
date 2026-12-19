/**
 * The markers on the house: lights, entities, a room's climate, washers and dryers, motion
 * sensors; what a tap and a hold on one does, and how a thing is named.
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import { isYaml, or } from "../core/values.ts";
import type { Item } from "../config/card.ts";
import {
  appIds,
  applianceView,
  deviceUses,
  itemName,
  latestOf,
  motionId,
  sinceText,
  toggleService,
} from "../model/markers.ts";
import { motionState } from "../model/motion.ts";
import { HouseView } from "./card.ts";
import { paint } from "./lit.ts";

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

const methods: Pick<
  HouseView,
  | "_buildLight"
  | "_buildEntity"
  | "_buildClimate"
  | "_buildApp"
  | "_appIds"
  | "_drawApps"
  | "_buildMot"
  | "_renderMotion"
  | "_bindTap"
  | "_runAction"
  | "_toggle"
  | "_itemName"
  | "_devUses"
  | "_sinceText"
  | "_sinceOf"
  | "_itemOf"
> &
  ThisType<HouseView> = {
  _buildLight(it, own) {
    const b = own(document.createElement("button"));
    b.className += " ico";
    b.type = "button";
    this._at(b, it.at, it.compact_at);
    const si = this._iconEl(b, it.icon, "ceiling");
    this._bindTap(b, it.entity ?? "", it);
    this._world.appendChild(b);
    this._lights.push({ it, b, si, layer: this._m.lights.find((l) => l.entity === it.entity) });
  },

  _buildEntity(it, own) {
    const b = own(document.createElement("button"));
    b.className += " ent";
    b.type = "button";
    this._at(b, it.at, it.compact_at);
    const disp = typeof it.display === "string" && it.display ? it.display : "icon";
    b.classList.add("d-" + disp);
    const si = disp !== "state" ? this._iconEl(b, it.icon, "lamp") : null;
    const lb = part("span", "st");
    if (disp !== "icon") b.appendChild(lb);
    this._bindTap(b, it.entity ?? "", it);
    this._world.appendChild(b);
    this._ents.push({ it, b, si, lb });
  },

  _buildClimate(it, own) {
    const t = own(document.createElement("div"));
    t.className += " tmp";
    t.setAttribute("role", "button");
    t.tabIndex = 0;
    this._at(t, it.at, it.compact_at);
    const v = part("span", "v", "–");
    const tg = it.climate.length ? part("b", "tg", "–") : null;
    const hu = it.humidity.length ? part("b", "hu", "–") : null;
    const fo = it.floor.length ? part("b", "fo", "–") : null;
    const co = it.co2.length ? part("b", "co", "–") : null;
    const sub =
      tg || hu || fo || co
        ? html`<div class="sub">${tg ? html`<span title="Target">${TARGET}${tg}</span>` : nothing}${hu ? html`<span title="Humidity">${DROP}${hu}</span>` : nothing}${fo ? html`<span title="Floor">${FLOOR}${fo}</span>` : nothing}${co ? html`<span title="CO2" class="co2r"><i>CO₂</i>${co}</span>` : nothing}</div>`
        : nothing;
    paint(t, html`<div class="main">${FLAME}${v}</div>${sub}`);
    // a tap: its window, unless tap_action says otherwise
    const open = (): void => {
      if (it.tap_action)
        this._runAction(t, or(it.climate[0], it.temperature[0]), it, it.tap_action, "tap");
      else void this._openClimate(it);
    };
    t.addEventListener("click", open);
    onEnter(t, open);
    this._world.appendChild(t);
    this._climates.push({ it, t, v, tg, hu, fo, co });
  },

  _buildApp(it, own) {
    const t = own(document.createElement("div"));
    t.className += " tmp app";
    t.setAttribute("role", "button");
    t.tabIndex = 0;
    this._at(t, it.at, it.compact_at);
    const ai = part("span", "ai");
    const v = part("span", "v", "–");
    const ph = part("span", "ph");
    const tl = part("span", "tl");
    paint(t, html`<div class="main">${ai}${v}</div><div class="sub">${ph}${tl}</div>`);
    this._icon(ai, or(it.icon, this._ic(it.kind === "dryer" ? "dryer" : "washer")));
    const open = (): void => {
      if (it.window) void this._openWindow(it.window, it.entity);
      else this.device.open(it.entity);
    };
    t.addEventListener("click", open);
    onEnter(t, open);
    this._world.appendChild(t);
    this._apps.push({ it, t, v, ph, tl });
  },

  _appIds(it) {
    return appIds(it);
  },

  _drawApps() {
    const h = this._hass;
    if (!h) return;
    for (const { it, t, v, ph, tl } of this._apps) {
      const now = applianceView(it, h, Date.now());
      v.textContent = now.value;
      ph.textContent = now.phase;
      tl.textContent = now.ready;
      tl.hidden = !tl.textContent;
      ph.hidden = !ph.textContent;
      t.classList.toggle("running", now.running);
      t.classList.toggle("done", now.done);
      t.classList.toggle("unavailable", now.down);
      t.title = [or(it.name, this._itemName(it)), v.textContent, ph.textContent]
        .filter(Boolean)
        .join(" · ");
    }
  },

  _buildMot(mo, own) {
    const el = own(document.createElement("div"));
    el.className += " mot";
    this._at(el, mo.at, mo.compact_at);
    const t = part("span", "t");
    paint(el, html`<div class="d"></div>${t}`);
    const id = motionId(mo);
    // a tap: its window; a hold: Home Assistant's dialog; unless tap_action or hold_action say otherwise
    this._hold(
      el,
      () => {
        if (mo.tap_action) this._runAction(el, id, mo, mo.tap_action, "tap");
        else void this._openMotion(mo);
      },
      () => {
        if (mo.hold_action) this._runAction(el, id, mo, mo.hold_action, "hold");
        else this._moreInfo(id);
      },
    );
    this._world.appendChild(el);
    this._motEls.push({ mo, el, t });
  },

  _renderMotion() {
    const hass = this._hass;
    if (!hass) return;
    const now = Date.now();
    for (const { mo, el, t } of this._motEls) {
      const s = motionState(mo, hass, now);
      el.classList.toggle("occ", s.occ);
      el.classList.toggle("mov", s.mov);
      el.classList.toggle("unavailable", s.unavailable);
      if (t.textContent !== s.text) t.textContent = s.text;
      el.title = this._itemName(mo);
    }
  },

  _bindTap(el, entityId, it = {}) {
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
        if (it.window) void this._openWindow(it.window, entityId);
        else if (it.history) void this._openHistory(entityId, it, true);
        else this.device.open(entityId, { readOnly: true });
      };
      const go = (): void => {
        const st = this._hass?.states[entityId];
        if (st?.state === "off") {
          this._svc("homeassistant", "turn_on", { entity_id: entityId });
          this._ok(el);
        } else if (st) look();
      };
      this._hold(el, go, look);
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
      if (it.tap_action) this._runAction(el, entityId, it, it.tap_action, "tap");
      else this._toggle(entityId);
    };
    const hold = (): void => {
      if (it.hold_action) this._runAction(el, entityId, it, it.hold_action, "hold");
      else if (it.history) void this._openHistory(entityId, it, false);
      else this._moreInfo(entityId);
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
  },

  _runAction(el, entityId, it, action, kind) {
    switch (action.action) {
      case "none":
        return;
      case "more-info":
        this._moreInfo(typeof action.entity === "string" ? action.entity : entityId);
        return;
      case "device-page":
        if (entityId) this.device.page(entityId);
        return;
      case "device":
        if (!entityId) return;
        if (it.history) void this._openHistory(entityId, it, false);
        else this.device.open(entityId);
        return;
      case "window":
        void this._openWindow(String(it.window), entityId);
        return;
      case "media": {
        const media = this._config.rooms.find((r) => r.id === it._room)?.media;
        this.media.open(isYaml(media) ? media : undefined);
        return;
      }
      case "turn-on":
        if (entityId && this._hass?.states[entityId]?.state === "off")
          this._svc("homeassistant", "turn_on", { entity_id: entityId });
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
  },

  _toggle(id) {
    const s = toggleService(id, this._hass);
    if (s) this._svc(s.domain, s.service, { entity_id: id });
    else this._moreInfo(id);
  },

  _itemName(it: Item) {
    return itemName(it, this._hass, (d) => this._devUses(d));
  },

  _devUses(dev) {
    const h = this._hass;
    if (!h) return 0;
    if (this._devUseFor !== h.entities) {
      this._devUseFor = h.entities;
      this._devUse = deviceUses(this._config.tabs, h);
    }
    return this._devUse.get(dev) ?? 0;
  },

  _sinceText(s) {
    const st = typeof s === "string" ? this._hass?.states[s] : (s ?? undefined);
    return sinceText(st, this._hass?.locale, Date.now());
  },

  _sinceOf(ids) {
    return this._sinceText(latestOf(ids, this._hass));
  },

  _itemOf(entityId) {
    return this._els.find(({ el }) => el._hv?.entity === entityId)?.el._hv;
  },
};
Object.assign(HouseView.prototype, methods);
