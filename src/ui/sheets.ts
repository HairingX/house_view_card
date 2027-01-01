/**
 * The card's own windows: the open window, the way back to the window it was opened from, closing
 * it; and opening a thing's window: one put together in the YAML, a room's climate, a motion
 * sensor, or a thing's history.
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import { attrStr } from "../core/hass.ts";
import { isYaml, listOf, nonEmpty, or, type Yaml } from "../core/values.ts";
import type { ClimateItem, Item, MotionItem } from "../config/card.ts";
import { climateWindow, motionId, motionWindow } from "../model/markers.ts";
import { readWindow } from "../config/windows.ts";
import type { HouseView } from "./card.ts";
import { keepPlace } from "./fit.ts";
import { paint } from "./lit.ts";
import * as drawing from "./windows.ts";
import { t } from "../core/i18n.ts";

const BACK = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>`;

/** The card's own windows: one open at a time, with the way back to those it was opened from. */
export class Windows {
  readonly #house: HouseView;
  #el: HTMLElement | null = null;
  #key: string | null = null;
  #stack: string[] = [];
  #renders: (() => void)[] = [];
  /** What ends with the open window. */
  #ends: (() => void)[] = [];
  #from: string | null = null;
  #drawing: typeof drawing | undefined;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** The open window, or null. */
  get el(): HTMLElement | null {
    return this.#el;
  }

  /** The open window's key in the address, or null for one that cannot be opened again. */
  get key(): string | null {
    return this.#key;
  }

  /** The keys of the windows the open one was opened from, the last the one it goes back to. */
  get stack(): readonly string[] {
    return this.#stack;
  }

  /** Gives the open window another key, as when it shows another tab, and puts it in the address. */
  setKey(key: string): void {
    this.#key = key;
    this.#house.address.syncSoon();
  }

  /** The next window opened keeps the way back to the open one. */
  drill(): void {
    this.#from = this.#el ? this.#key : null;
  }

  /** The next window opened has no way back to the open one. */
  undrill(): void {
    this.#from = null;
  }

  /**
   * Opens a window in place of the open one, and gives its body to fill. A window opened again by
   * the same key keeps the way back of the one it replaces.
   */
  open(title: string, key?: string | null): HTMLElement {
    const h = this.#house;
    const from = this.#from;
    const st = this.#stack;
    this.#from = null;
    // a second tap on what opened a window opens it again in place
    const stack =
      from && from !== key
        ? [...st, from]
        : st.length > 0 && st[st.length - 1] === key
          ? st.slice(0, -1)
          : key && key === this.#key
            ? st
            : [];
    this.close();
    this.#stack = stack;
    this.#key = nonEmpty(key);
    h.address.syncSoon();
    const sh = document.createElement("div");
    sh.className = "sheet";
    const name = document.createElement("span");
    name.textContent = title;
    const body = document.createElement("div");
    body.className = "body";
    const last = stack[stack.length - 1];
    const back = (to: string): void => {
      const state: unknown = history.state;
      if (isYaml(state) && state.hv) history.back();
      else h.address.open(to);
    };
    paint(
      sh,
      html`<div class="box"><h3>${
        last === undefined
          ? nothing
          : html`<button class="bk" type="button" aria-label="${t("back")}" @click=${() => {
              back(last);
            }}>${BACK}</button>`
      }${name}<button class="x" type="button" aria-label="${t("close")}" @click=${() => {
        this.close();
      }}>×</button></h3>${body}</div>`,
    );
    sh.addEventListener("pointerdown", (e) => {
      if (e.target === sh) this.close();
    });
    this.#renders = [];
    h._ui.appendChild(sh);
    this.#el = sh;
    h._armIdle();
    return body;
  }

  /** Draws the open window again, where it is scrolled to staying in sight. */
  redraw(): void {
    const body = this.#el?.querySelector(".body");
    if (!body) return;
    const keep = keepPlace(() => body);
    this.#renders.forEach((f) => {
      f();
    });
    keep();
  }

  /** Adds a drawing of the open window's, done again on each redraw until it closes. */
  onRedraw(draw: () => void): void {
    this.#renders.push(draw);
  }

  /** Adds what ends with the open window, such as a subscription. */
  onClose(end: () => void): void {
    this.#ends.push(end);
  }

  /** Closes the open window, and forgets the way back. */
  close(): void {
    const h = this.#house;
    const ends = this.#ends;
    this.#ends = [];
    for (const end of ends) end();
    if (this.#el) h.address.syncSoon();
    this.#el?.remove();
    this.#el = null;
    this.#key = null;
    this.#stack = [];
    this.#renders = [];
    // it can close before the card is first built
    if ("_card" in h) h._card.classList.remove("dim-sheet");
  }

  /** The module that draws a window's content, with the charger's and the cars' parts in it. */
  content(): Promise<typeof drawing> {
    if (!this.#drawing) {
      this.#drawing = drawing;
      drawing.registerParts(this.#house.ev.parts());
    }
    return Promise.resolve(this.#drawing);
  }

  /** Opens a window of `windows:` by its name, on a tab; Home Assistant's dialog where there is none. */
  async openNamed(name: string, entityId?: string | null, tab?: string): Promise<void> {
    const h = this.#house;
    const w = Object.hasOwn(h._config.windows, name) ? h._config.windows[name] : undefined;
    (await this.content()).openWindow(h, name, w, entityId, {
      ...(tab === undefined ? {} : { tab }),
    });
  }

  /** Opens a motion sensor's window: the one its `window:` names, or the card's own. */
  async openMotion(mo: MotionItem): Promise<void> {
    const id = motionId(mo);
    if (!id) return;
    if (mo.window) {
      await this.openNamed(mo.window, id);
      return;
    }
    const h = this.#house;
    const w = readWindow(motionWindow(mo, h._hass, h.markers.name(mo)));
    (await this.content()).openWindow(h, id, w, id, { key: () => `motion:${id}` });
  }

  /** Opens a climate's window, on a tab: the one its `window:` names, or the card's own. */
  async openClimate(it: ClimateItem, tab?: string): Promise<void> {
    const id = or(it.climate[0], it.temperature[0]);
    if (it.window) {
      await this.openNamed(it.window, id);
      return;
    }
    const h = this.#house;
    const w = readWindow(climateWindow(it, h._hass, h.markers.name(it)));
    (await this.content()).openWindow(h, id ?? "", w, id, {
      ...(tab === undefined ? {} : { tab }),
      key: (k: string | null | undefined) =>
        `climate:${String(id)}${k != null && it.climate.length > 1 ? ":" + k : ""}`,
    });
  }

  /**
   * Opens a marker's history: its on and off (not for what must not be turned off), its readings
   * over the last day shaded while it was on, then all its device's values.
   */
  async openHistory(entityId: string, it: Partial<Item>, readOnly: boolean): Promise<void> {
    const h = this.#house;
    const name = or(or(it.name, attrStr(h._hass?.states[entityId], "friendly_name")), entityId);
    const hist = it.history;
    const o: Yaml = isYaml(hist) ? hist : { entities: hist };
    // What must stay on shows when it was off, in red, listed.
    const shade = readOnly
      ? { entity: entityId, is: "off", label: t("off"), color: "#ff8a7a59", list: true }
      : { entity: entityId, is: "on", label: t("on") };
    const w = readWindow({
      title: name,
      blocks: [
        ...(readOnly ? [] : [{ type: "switches", items: [{ entity: entityId, label: t("on") }] }]),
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
    (await this.content()).openWindow(h, `history:${entityId}`, w, entityId, {
      key: () => `history:${entityId}`,
    });
  }
}
