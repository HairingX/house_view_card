/**
 * A room's panel: what of its Home Assistant area the picture does not show, and its scenes.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { nonEmpty } from "../core/values.ts";
import * as model from "../model/rooms.ts";
import { HouseViewCard } from "./card.ts";
import { keepPlace } from "./fit.ts";
import { CHEV_L, CHEV_R } from "./glyphs.ts";
import { add, paint } from "./lit.ts";

/** How many scenes a room shows at first: a main room may have sixty. */
const SHOW = 8;

/** States in which a thing is on. */
const ON = ["on", "open", "playing", "unlocked", "heat", "cool"];

function button(text: string, cls?: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  if (cls) b.className = cls;
  b.textContent = text;
  return b;
}

type Methods = Pick<
  HouseViewCard,
  | "_rpHidden"
  | "_roomPanel"
  | "_buildRoomPanel"
  | "_roomThings"
  | "_recentScenes"
  | "_allScenes"
  | "_renderRoomPanel"
  | "_renderRoomPanel0"
>;

const methods: Methods & ThisType<HouseViewCard> = {
  // kept per browser, so that the picture keeps the whole screen; ui.room_panel: closed starts so
  _rpHidden() {
    return (nonEmpty(this._pref("room_panel")) ?? this._config.ui.room_panel) === "closed";
  },

  _roomPanel(show) {
    const r = this._roomOpen;
    if (!r) return;
    this._pref("room_panel", show ? "open" : "closed");
    const pn = this._rpanel;
    if (!show && pn) {
      this._rpanel = null;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) pn.remove();
      else {
        pn.classList.add("out");
        setTimeout(() => {
          pn.remove();
        }, 460);
      }
    }
    this._buildRoomPanel(r);
    this._safeTop = 0;
    this._safeKey = null;
    this._layout();
    // the keyboard stays on the button that was pressed
    (show ? this._rpanel?.querySelector<HTMLElement>(".rtog") : this._rshow)?.focus({
      preventScroll: true,
    });
  },

  _buildRoomPanel(r) {
    this._rshow?.remove();
    this._rshow = null;
    if (this._rpHidden()) {
      this._rpanel?.remove();
      this._rpanel = null;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rshow";
      paint(b, CHEV_L);
      b.setAttribute("aria-label", "Show the panel");
      b.setAttribute("aria-expanded", "false");
      b.title = "Show the panel";
      b.addEventListener("click", () => {
        this._roomPanel(true);
      });
      this._ui.appendChild(b);
      this._rshow = b;
      return;
    }
    this._rpanel?.remove();
    const p = document.createElement("div");
    p.className = "rpanel";
    const ra = document.createElement("div");
    ra.className = "rall";
    const simple = button("Simple");
    simple.dataset.a = "0";
    const all = button("All");
    all.dataset.a = "1";
    ra.append(simple, all);
    ra.hidden = !this._roomHasExtra;
    paint(
      p,
      html`<div class="rh"><span class="rn"></span>${ra}<button class="rtog" type="button" aria-label="Hide the panel" aria-expanded="true" title="Hide the panel" @click=${() => {
        this._roomPanel(false);
      }}>${CHEV_R}</button></div><div class="rwarn"></div><div class="rb"></div>`,
    );
    const paintA = (): void => {
      for (const b of [simple, all])
        b.classList.toggle("cur", (b.dataset.a === "1") === this._roomAll);
    };
    paintA();
    for (const b of [simple, all]) {
      b.addEventListener("click", () => {
        this._roomAll = b.dataset.a === "1";
        paintA();
        this._applyVis();
        if (r.pack.room) this._placeInRoom(r);
        this._spreadRoom();
        this._safeTop = 0;
        this._safeKey = null;
        this._layout();
        this._rpKey = null;
        this._renderRoomPanel();
      });
    }
    this._ui.appendChild(p);
    this._rpanel = p;
    this._rpKey = null;
    this._rwKey = null;
    this._renderRoomPanel();
    this._renderRoomWarn();
  },

  _roomThings(r) {
    const h = this._hass;
    const name = this._roomName(r);
    if (!h) return { scenes: [], list: [], name };
    return model.roomThings(h, model.roomAreas(r), this._roomShown ?? new Set(), name);
  },

  _recentScenes(ids) {
    return this._hass ? model.recentScenes(this._hass, ids) : [...ids];
  },

  // every scene of a room in a window: a search field and a compact list, by name
  _allScenes(ids, room) {
    const body = this._sheet(`Scenes · ${room}`, null);
    const nm = (id: string): string => this._sceneName(id, { name: room });
    const q = document.createElement("input");
    q.type = "search";
    q.className = "scq";
    q.placeholder = "Search scenes";
    q.setAttribute("aria-label", "Search scenes");
    body.appendChild(q);
    const g = document.createElement("div");
    g.className = "scl";
    body.appendChild(g);
    const bs = [...ids]
      .sort((a, b) => nm(a).localeCompare(nm(b), undefined, { numeric: true }))
      .map((id) => {
        const b = button(nm(id));
        b.addEventListener("click", () => {
          this._ok(b);
          this._toggle(id);
        });
        g.appendChild(b);
        return b;
      });
    q.addEventListener("input", () => {
      const w = q.value.trim().toLowerCase();
      for (const b of bs) b.hidden = !!w && !b.textContent.toLowerCase().includes(w);
    });
    this._sheetRender?.();
  },

  _renderRoomPanel() {
    const k = keepPlace(() => this._rpanel?.querySelector(".rb"));
    this._renderRoomPanel0();
    k();
  },

  _renderRoomPanel0() {
    const r = this._roomOpen;
    const p = this._rpanel;
    const h = this._hass;
    if (!r || !p || !h) return;
    const t = this._roomThings(r);
    const few = this._recentScenes(t.scenes).slice(0, SHOW);
    const nm = (id: string): string => this._sceneName(id, { name: t.name });
    const key = JSON.stringify([t.name, t.scenes, few, t.list.map((x) => x.id)]);
    if (key !== this._rpKey) {
      this._rpKey = key;
      const rn = p.querySelector(".rn");
      if (rn) rn.textContent = t.name;
      const body = p.querySelector(".rb");
      if (body) {
        body.textContent = "";
        this._rpRows = [];
        if (!r.area) {
          add(
            body,
            html`<p class="hint">Add <b>area:</b> (the HA area id) to this room to list its devices and scenes.</p>`,
          );
        }
        if (t.scenes.length) {
          add(body, html`<h4>Scenes</h4>`);
          const g = document.createElement("div");
          g.className = "rsc";
          // the ones used last, and the way to all of them
          for (const id of few) {
            const b = button(nm(id));
            b.addEventListener("click", () => {
              this._ok(b);
              this._toggle(id);
            });
            g.appendChild(b);
          }
          if (t.scenes.length > SHOW) {
            const b = button(`All scenes (${String(t.scenes.length)})`, "all");
            b.addEventListener("click", () => {
              this._allScenes(t.scenes, t.name);
            });
            g.appendChild(b);
          }
          body.appendChild(g);
        }
        // nothing left over: no heading, and no empty state
        if (t.list.length) add(body, html`<h4>Not on the picture</h4>`);
        for (const x of t.list) {
          const row = document.createElement("div");
          row.className = "rrow";
          const ib = document.createElement("button");
          ib.type = "button";
          ib.className = "ri";
          const si = this._iconEl(ib, null, "lamp");
          this._bindTap(ib, x.id);
          const tx = document.createElement("button");
          tx.type = "button";
          tx.className = "rt";
          const name = document.createElement("span");
          name.textContent = x.name;
          const st = document.createElement("small");
          tx.append(name, st);
          tx.addEventListener("click", () => {
            this._moreInfo(x.id);
          });
          row.append(ib, tx);
          body.appendChild(row);
          this._rpRows.push({ x, ib, si, st });
        }
      }
    }
    for (const { x, ib, si, st } of this._rpRows) {
      const s = h.states[x.id];
      if (si) {
        si.hass = h;
        si.stateObj = s;
      }
      ib.classList.toggle("on", !!s && ON.includes(s.state));
      ib.classList.toggle("unavailable", !s || s.state === "unavailable");
      const v = s ? (h.formatEntityState ? h.formatEntityState(s) : s.state) : "unavailable";
      if (st.textContent !== v) st.textContent = v;
    }
  },
};

Object.assign(HouseViewCard.prototype, methods);
