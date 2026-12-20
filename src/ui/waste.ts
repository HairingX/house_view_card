/**
 * The bins: one chip by the road with the bins of the next collection, and a window with every
 * bin, each marked out on its own.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { attrStr } from "../core/hass.ts";
import { or } from "../core/values.ts";
import {
  binWhen,
  binsByDate,
  chipDays,
  markBinCall,
  wasteBins,
  wasteState,
  type BinState,
  type WasteState,
} from "../model/waste.ts";
import type { WasteItem } from "../config/card.ts";
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import { paint } from "./lit.ts";
import type { Own, StateIcon, WasteMarker } from "./types.ts";
import { t } from "../core/i18n.ts";

/** The house's bins: their chips by the road, and the window with every bin. */
export class Waste {
  readonly #house: HouseView;
  /** Every chip, as built. */
  chips: WasteMarker[] = [];

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Builds a chip of the bins, which opens their window. */
  build(it: WasteItem, own: Own): void {
    const h = this.#house;
    const el = own(document.createElement("div"));
    el.className += " waste";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    h._at(el, it.at, it.compact_at);
    el.addEventListener("click", () => {
      this.open(it);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.open(it);
    });
    h._world.appendChild(el);
    this.chips.push({ it, el });
  }

  /** The bins' state now: each bin, and the next collection; no bins without Home Assistant. */
  state(it: WasteItem): WasteState {
    const hass = this.#house._hass;
    const now = new Date();
    return wasteState(it, hass ? wasteBins(it, hass, now) : [], now);
  }

  #icon(host: HTMLElement, b: BinState, chip?: boolean): void {
    // The chip on the map is small: a bin's own icon reads better there than the integration's picture.
    const pic = attrStr(b.s, "entity_picture");
    if (b.icon && (chip || !pic) && customElements.get("ha-icon")) {
      const i = document.createElement("ha-icon");
      i.setAttribute("icon", b.icon);
      if (b.color) i.style.color = b.color;
      host.appendChild(i);
      return;
    }
    if (pic) {
      const im = document.createElement("img");
      im.src = pic;
      im.alt = "";
      host.appendChild(im);
      return;
    }
    if (customElements.get("ha-state-icon")) {
      const si: StateIcon = document.createElement("ha-state-icon");
      si.hass = this.#house._hass;
      si.stateObj = b.s;
      host.appendChild(si);
      return;
    }
    host.textContent = "🗑";
  }

  /** Draws every chip again where what it shows has changed. */
  render(): void {
    for (const { it, el } of this.chips) {
      const st = this.state(it);
      const key = JSON.stringify([st.level, st.min, st.next.map((b) => [b.entity, b.out])]);
      if (el.dataset.k === key) continue;
      el.dataset.k = key;
      el.className = el.className.replace(/ (later|soon|now|done)\b/g, "") + " " + st.level;
      el.textContent = "";
      const ic = document.createElement("div");
      ic.className = "icons";
      el.appendChild(ic);
      for (const b of st.next) {
        const d = document.createElement("span");
        d.className = "bin" + (b.out ? " out" : "");
        this.#icon(d, b, true);
        ic.appendChild(d);
      }
      const t = document.createElement("span");
      t.className = "days";
      t.textContent = chipDays(st.min);
      el.appendChild(t);
      el.title = st.next.map((b) => b.name).join(", ");
    }
  }

  /** Opens the window of the bins, where each can be marked out. */
  open(it: WasteItem): void {
    const h = this.#house;
    const body = h.windows.open(or(h.markers.name(it), t("bins")));
    const g = document.createElement("div");
    g.className = "bins";
    body.appendChild(g);
    let last = "";
    const draw = (): void => {
      const st = this.state(it);
      const key = JSON.stringify(st.bins.map((b) => [b.days, b.out, b.date]));
      if (key === last) return;
      last = key;
      g.textContent = "";
      for (const b of binsByDate(st.bins)) {
        const r = document.createElement("div");
        r.className = "row2" + (b.days === 1 ? " next" : "");
        const ic = document.createElement("span");
        ic.className = "bin";
        this.#icon(ic, b);
        const nm = document.createElement("span");
        nm.className = "nm";
        paint(nm, html`<span>${b.name}</span><small>${binWhen(b.days)}</small>`);
        r.append(ic, nm);
        // Not on its collection day: it has been collected already.
        if (b.flag && b.days !== 0) {
          const tg = document.createElement("button");
          tg.type = "button";
          tg.className = "tg" + (b.out ? " on" : "");
          tg.textContent = b.out ? t("binOut") : t("binMarkOut");
          tg.addEventListener("click", () => {
            answer(h, tg);
            const call = markBinCall(b, !b.out);
            h._svc(call.domain, call.service, call.data);
          });
          r.appendChild(tg);
        }
        g.appendChild(r);
      }
    };
    draw();
    h.windows.onRedraw(draw);
  }
}
