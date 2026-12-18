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
  ymd,
} from "../model/waste.ts";
import { HouseViewCard } from "./card.ts";
import { paint } from "./lit.ts";
import type { StateIcon } from "./types.ts";

const methods: Pick<
  HouseViewCard,
  | "_buildWaste"
  | "_ymd"
  | "_wasteBins"
  | "_markBin"
  | "_wasteState"
  | "_binIcon"
  | "_renderWaste"
  | "_wasteSheet"
> &
  ThisType<HouseViewCard> = {
  _buildWaste(it, own) {
    const el = own(document.createElement("div"));
    el.className += " waste";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    this._at(el, it.at, it.compact_at);
    el.addEventListener("click", () => {
      this._wasteSheet(it);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this._wasteSheet(it);
    });
    this._world.appendChild(el);
    this._wastes.push({ it, el });
  },

  _ymd(d) {
    return ymd(d);
  },

  _wasteBins(it) {
    return this._hass ? wasteBins(it, this._hass, new Date()) : [];
  },

  _markBin(b, out) {
    const call = markBinCall(b, out);
    this._svc(call.domain, call.service, call.data);
  },

  _wasteState(it) {
    return wasteState(it, this._wasteBins(it), new Date());
  },

  _binIcon(host, b, chip) {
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
      si.hass = this._hass;
      si.stateObj = b.s;
      host.appendChild(si);
      return;
    }
    host.textContent = "🗑";
  },

  _renderWaste() {
    for (const { it, el } of this._wastes) {
      const st = this._wasteState(it);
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
        this._binIcon(d, b, true);
        ic.appendChild(d);
      }
      const t = document.createElement("span");
      t.className = "days";
      t.textContent = chipDays(st.min);
      el.appendChild(t);
      el.title = st.next.map((b) => b.name).join(", ");
    }
  },

  _wasteSheet(it) {
    const body = this._sheet(or(this._itemName(it), "Bins"));
    const g = document.createElement("div");
    g.className = "bins";
    body.appendChild(g);
    let last = "";
    const draw = (): void => {
      const st = this._wasteState(it);
      const key = JSON.stringify(st.bins.map((b) => [b.days, b.out, b.date]));
      if (key === last) return;
      last = key;
      g.textContent = "";
      for (const b of binsByDate(st.bins)) {
        const r = document.createElement("div");
        r.className = "row2" + (b.days === 1 ? " next" : "");
        const ic = document.createElement("span");
        ic.className = "bin";
        this._binIcon(ic, b);
        const nm = document.createElement("span");
        nm.className = "nm";
        paint(nm, html`<span>${b.name}</span><small>${binWhen(b.days)}</small>`);
        r.append(ic, nm);
        // Not on its collection day: it has been collected already.
        if (b.flag && b.days !== 0) {
          const tg = document.createElement("button");
          tg.type = "button";
          tg.className = "tg" + (b.out ? " on" : "");
          tg.textContent = b.out ? "Out ✓" : "Mark as out";
          tg.addEventListener("click", () => {
            this._ok(tg);
            this._markBin(b, !b.out);
          });
          r.appendChild(tg);
        }
        g.appendChild(r);
      }
    };
    draw();
    this._sheetRenders.push(draw);
  },
};
Object.assign(HouseViewCard.prototype, methods);
