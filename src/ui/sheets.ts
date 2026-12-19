/**
 * The card's own windows ("sheets"): opening one, the way back to the window it was opened from,
 * closing it, and the press that answers a tap; and opening a thing's window: one put together in
 * the YAML, a room's climate, a motion sensor, or a thing's history.
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import { attrStr } from "../core/hass.ts";
import { isYaml, listOf, nonEmpty, or, type Yaml } from "../core/values.ts";
import { climateWindow, motionId, motionWindow } from "../model/markers.ts";
import { readWindow } from "../config/windows.ts";
import { HouseView } from "./card.ts";
import { keepPlace } from "./fit.ts";
import { paint } from "./lit.ts";
import * as windows from "./windows.ts";

/** How long a press lasts before it is a hold, in milliseconds. */
const HOLD_MS = 500;

const BACK = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>`;

const methods: Pick<
  HouseView,
  | "_ok"
  | "_hold"
  | "_drill"
  | "_sheet"
  | "_keepPlace"
  | "_closeSheet"
  | "_openWindow"
  | "_climateWindow"
  | "_motionWindow"
  | "_openMotion"
  | "_openClimate"
  | "_openHistory"
  | "_win"
> &
  ThisType<HouseView> = {
  _ok(el) {
    // a ripple from where the finger touched, then a short green edge
    if (!el?.isConnected) return;
    const r = el.getBoundingClientRect();
    const p = this._pdown;
    const at: [number, number] =
      p &&
      Date.now() - p.t < 1500 &&
      p.x >= r.left &&
      p.x <= r.right &&
      p.y >= r.top &&
      p.y <= r.bottom
        ? [p.x - r.left, p.y - r.top]
        : [r.width / 2, r.height / 2];
    if (
      (el instanceof HTMLElement || el instanceof SVGElement) &&
      getComputedStyle(el).position === "static"
    )
      el.style.position = "relative";
    const w = document.createElement("span");
    w.className = "ripw";
    const d = document.createElement("span");
    d.className = "rip";
    const R = Math.hypot(Math.max(at[0], r.width - at[0]), Math.max(at[1], r.height - at[1]));
    d.style.left = `${String(at[0] - R)}px`;
    d.style.top = `${String(at[1] - R)}px`;
    d.style.width = `${String(2 * R)}px`;
    d.style.height = `${String(2 * R)}px`;
    w.appendChild(d);
    el.appendChild(w);
    el.classList.remove("ok");
    // the browser must see the class gone before it comes back, or the edge does not light again
    el.getBoundingClientRect();
    el.classList.add("ok");
    setTimeout(() => {
      w.remove();
      el.classList.remove("ok");
    }, 800);
  },

  _hold(el, tap, hold) {
    let t: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    let down = false;
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      down = true;
      held = false;
      t = setTimeout(() => {
        held = true;
        hold();
      }, HOLD_MS);
      // a finger that lifts anywhere ends the press: also when what it went down on was drawn anew
      // under it, which would otherwise turn the tap into a hold half a second later
      const end = (): void => {
        clearTimeout(t);
        window.removeEventListener("pointerup", end, true);
        window.removeEventListener("pointercancel", end, true);
      };
      window.addEventListener("pointerup", end, true);
      window.addEventListener("pointercancel", end, true);
    });
    el.addEventListener("pointerup", (e) => {
      clearTimeout(t);
      if (down && !held) {
        this._ghost = { t: Date.now(), x: e.clientX, y: e.clientY };
        tap();
      }
      down = false;
      e.preventDefault();
    });
    el.addEventListener("pointerleave", () => {
      clearTimeout(t);
      down = false;
    });
    el.addEventListener("pointercancel", () => {
      clearTimeout(t);
      down = false;
    });
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
  },

  _drill() {
    // the next window keeps the way back to this one
    this._drillFrom = this._sheetEl ? this._sheetKey : null;
  },

  _sheet(title, key) {
    const from = this._drillFrom;
    const st = this._sheetStack;
    this._drillFrom = null;
    // a second tap on what opened a window opens it again in place
    const stack =
      from && from !== key
        ? [...st, from]
        : st.length > 0 && st[st.length - 1] === key
          ? st.slice(0, -1)
          : key && key === this._sheetKey
            ? st
            : [];
    this._closeSheet();
    this._sheetStack = stack;
    this._sheetKey = nonEmpty(key);
    this._navSoon();
    const sh = document.createElement("div");
    sh.className = "sheet";
    const name = document.createElement("span");
    name.textContent = title;
    const body = document.createElement("div");
    body.className = "body";
    const back = (): void => {
      const state: unknown = history.state;
      if (isYaml(state) && state.hv) {
        history.back();
        return;
      }
      const last = stack[stack.length - 1];
      if (last !== undefined) this._openKey(last);
    };
    paint(
      sh,
      html`<div class="box"><h3>${stack.length ? html`<button class="bk" type="button" aria-label="Back" @click=${back}>${BACK}</button>` : nothing}${name}<button class="x" type="button" aria-label="Close" @click=${() => {
        this._closeSheet();
      }}>×</button></h3>${body}</div>`,
    );
    sh.addEventListener("pointerdown", (e) => {
      if (e.target === sh) this._closeSheet();
    });
    this._sheetRenders = [];
    this._sheetRender = () => {
      const keep = this._keepPlace(sh.querySelector(".box"));
      this._sheetRenders.forEach((f) => {
        f();
      });
      keep();
    };
    this._ui.appendChild(sh);
    this._sheetEl = sh;
    this._armIdle();
    return body;
  },

  _keepPlace(box) {
    return keepPlace(() => box);
  },

  _closeSheet() {
    if (this._sheetEl) this._navSoon();
    this._sheetEl?.remove();
    this._sheetEl = null;
    this._sheetKey = null;
    this._sheetStack = [];
    this._sheetRender = null;
    this._sheetRenders = [];
    // it can close before the card is first built
    (this._card as HTMLElement | undefined)?.classList.remove("dim-sheet");
  },

  async _openWindow(name, entityId, tab) {
    const w = Object.hasOwn(this._config.windows, name) ? this._config.windows[name] : undefined;
    (await this._win()).openWindow(this, name, w, entityId, {
      ...(tab === undefined ? {} : { tab }),
    });
  },

  _climateWindow(it) {
    return readWindow(climateWindow(it, this._hass, this.markers.name(it)));
  },

  _motionWindow(mo) {
    return readWindow(motionWindow(mo, this._hass, this.markers.name(mo)));
  },

  async _openMotion(mo) {
    const id = motionId(mo);
    if (!id) return;
    if (mo.window) {
      await this._openWindow(mo.window, id);
      return;
    }
    (await this._win()).openWindow(this, id, this._motionWindow(mo), id, {
      key: () => `motion:${id}`,
    });
  },

  async _openClimate(it, tab) {
    const id = or(it.climate[0], it.temperature[0]);
    if (it.window) {
      await this._openWindow(it.window, id);
      return;
    }
    (await this._win()).openWindow(this, id ?? "", this._climateWindow(it), id, {
      ...(tab === undefined ? {} : { tab }),
      key: (k: string | null | undefined) =>
        `climate:${String(id)}${k != null && it.climate.length > 1 ? ":" + k : ""}`,
    });
  },

  // On a marker: its on and off (not for what must not be turned off), its readings over the last
  // day shaded while it was on, then all its device's values.
  async _openHistory(entityId, it, readOnly) {
    const name = or(or(it.name, attrStr(this._hass?.states[entityId], "friendly_name")), entityId);
    const h = it.history;
    const o: Yaml = isYaml(h) ? h : { entities: h };
    // What must stay on shows when it was off, in red, listed.
    const shade = readOnly
      ? { entity: entityId, is: "off", label: "Off", color: "#ff8a7a59", list: true }
      : { entity: entityId, is: "on", label: "On" };
    const w = readWindow({
      title: name,
      blocks: [
        ...(readOnly ? [] : [{ type: "switches", items: [{ entity: entityId, label: "On" }] }]),
        {
          type: "history",
          entities: listOf(o.entities),
          hours: o.hours,
          periods: o.periods,
          shade,
        },
        { type: "device", entity: entityId, read_only: readOnly },
      ],
    });
    (await this._win()).openWindow(this, `history:${entityId}`, w, entityId, {
      key: () => `history:${entityId}`,
    });
  },

  _win() {
    if (!this._winMod) {
      this._winMod = windows;
      windows.registerParts(this.ev.parts());
    }
    return Promise.resolve(this._winMod);
  },
};

Object.assign(HouseView.prototype, methods);
