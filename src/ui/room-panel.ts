/**
 * A room's panel: what of its Home Assistant area the picture does not show, and its scenes.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import type { Hass } from "../core/hass.ts";
import { nonEmpty } from "../core/values.ts";
import * as model from "../model/rooms.ts";
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import type { Rooms } from "./rooms.ts";
import { keepPlace } from "./fit.ts";
import { CHEV_L, CHEV_R } from "./glyphs.ts";
import { add, paint } from "./lit.ts";
import type { Room, StateIcon } from "./types.ts";
import { t } from "../core/i18n.ts";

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

/** A row of the panel: a thing of the room's area, its icon and its state. */
interface Row {
  readonly x: model.RoomThing;
  readonly ib: HTMLElement;
  readonly si: StateIcon | null;
  readonly st: Element;
}

/** The open room's panel, or the button that shows it again while it is hidden. */
export class RoomPanel {
  readonly #house: HouseView;
  readonly #rooms: Rooms;
  /** The panel, while it is shown. */
  el: HTMLElement | null = null;
  /** The button that shows the panel again, while it is hidden. */
  opener: HTMLElement | null = null;
  /** What the panel's warnings were last drawn from. */
  warnKey: string | null = null;
  #key: string | null = null;
  #rows: Row[] = [];

  constructor(house: HouseView, rooms: Rooms) {
    this.#house = house;
    this.#rooms = rooms;
  }

  // kept per browser, so that the picture keeps the whole screen; ui.room_panel: closed starts so
  #hidden(): boolean {
    const h = this.#house;
    return (nonEmpty(h._pref("room_panel")) ?? h._config.ui.room_panel) === "closed";
  }

  /** Shows or hides the open room's panel, and keeps the choice in this browser. */
  toggle(show: boolean): void {
    const h = this.#house;
    const r = this.#rooms.current;
    if (!r) return;
    h._pref("room_panel", show ? "open" : "closed");
    const pn = this.el;
    if (!show && pn) {
      this.el = null;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) pn.remove();
      else {
        pn.classList.add("out");
        setTimeout(() => {
          pn.remove();
        }, 460);
      }
    }
    this.build(r);
    h._safeTop = 0;
    h._safeKey = null;
    h._layout();
    // the keyboard stays on the button that was pressed
    (show ? this.el?.querySelector<HTMLElement>(".rtog") : this.opener)?.focus({
      preventScroll: true,
    });
  }

  /** Builds a room's panel, or the button that shows it while it is hidden. */
  build(r: Room): void {
    const h = this.#house;
    const rooms = this.#rooms;
    this.opener?.remove();
    this.opener = null;
    if (this.#hidden()) {
      this.el?.remove();
      this.el = null;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rshow";
      paint(b, CHEV_L);
      b.setAttribute("aria-label", t("showPanel"));
      b.setAttribute("aria-expanded", "false");
      b.title = t("showPanel");
      b.addEventListener("click", () => {
        this.toggle(true);
      });
      h._ui.appendChild(b);
      this.opener = b;
      return;
    }
    this.el?.remove();
    const p = document.createElement("div");
    p.className = "rpanel";
    const ra = document.createElement("div");
    ra.className = "rall";
    const simple = button(t("simple"));
    simple.dataset.a = "0";
    const all = button(t("all"));
    all.dataset.a = "1";
    ra.append(simple, all);
    ra.hidden = !rooms.hasExtra;
    paint(
      p,
      html`<div class="rh"><span class="rn"></span>${ra}<button class="rtog" type="button" aria-label="${t("hidePanel")}" aria-expanded="true" title="${t("hidePanel")}" @click=${() => {
        this.toggle(false);
      }}>${CHEV_R}</button></div><div class="rscroll"><div class="rwarn"></div><div class="rb"></div></div>`,
    );
    const paintA = (): void => {
      for (const b of [simple, all])
        b.classList.toggle("cur", (b.dataset.a === "1") === rooms.showAll);
    };
    paintA();
    for (const b of [simple, all]) {
      b.addEventListener("click", () => {
        rooms.showAll = b.dataset.a === "1";
        paintA();
        rooms.showMarkers();
        if (r.pack.room) rooms.place(r);
        rooms.spread();
        h._safeTop = 0;
        h._safeKey = null;
        h._layout();
        this.#key = null;
        this.render();
      });
    }
    h._ui.appendChild(p);
    this.el = p;
    this.#key = null;
    this.warnKey = null;
    this.render();
    h.warnings.room();
  }

  /** Takes the panel and its button away; the panel slides out when asked to. */
  remove(slide: boolean): void {
    const pn = this.el;
    this.el = null;
    this.opener?.remove();
    this.opener = null;
    if (pn && slide) {
      pn.classList.add("out");
      setTimeout(() => {
        pn.remove();
      }, 460);
    } else pn?.remove();
  }

  // every scene of a room in a window: a search field and a compact list, by name
  #allScenes(ids: readonly string[], room: string): void {
    const h = this.#house;
    const body = h.windows.open(t("scenesOf", { room }), null);
    const nm = (id: string): string => h.covers.sceneName(id, { name: room });
    const q = document.createElement("input");
    q.type = "search";
    q.className = "scq";
    q.placeholder = t("searchScenes");
    q.setAttribute("aria-label", t("searchScenes"));
    body.appendChild(q);
    const g = document.createElement("div");
    g.className = "scl";
    body.appendChild(g);
    const bs = [...ids]
      .sort((a, b) => nm(a).localeCompare(nm(b), undefined, { numeric: true }))
      .map((id) => {
        const b = button(nm(id));
        b.addEventListener("click", () => {
          answer(h, b);
          h.markers.toggle(id);
        });
        g.appendChild(b);
        return b;
      });
    q.addEventListener("input", () => {
      const w = q.value.trim().toLowerCase();
      for (const b of bs) b.hidden = !!w && !b.textContent.toLowerCase().includes(w);
    });
    h.windows.redraw();
  }

  /** What of a room's Home Assistant area its panel lists: its scenes, and what is not on the picture. */
  things(hass: Hass, r: Room): model.RoomThings {
    return model.roomThings(hass, model.roomAreas(r), this.#rooms.shown, this.#rooms.name(r));
  }

  /** Draws the open room's panel from Home Assistant's state, keeping where it is scrolled to. */
  render(): void {
    const k = this.hold();
    this.#render();
    k();
  }

  /**
   * Holds on to what the panel shows across an update: call it before, and what it returns after.
   * At its start the panel stays at its start, so that a warning that comes there is seen.
   */
  hold(): () => void {
    const box = this.el?.querySelector(".rscroll");
    return box?.scrollTop ? keepPlace(() => box) : () => undefined;
  }

  #render(): void {
    const house = this.#house;
    const r = this.#rooms.current;
    const p = this.el;
    const h = house._hass;
    if (!r || !p || !h) return;
    const things = this.things(h, r);
    const few = model.recentScenes(h, things.scenes).slice(0, SHOW);
    const nm = (id: string): string => house.covers.sceneName(id, { name: things.name });
    const key = JSON.stringify([things.name, things.scenes, few, things.list.map((x) => x.id)]);
    if (key !== this.#key) {
      this.#key = key;
      const rn = p.querySelector(".rn");
      if (rn) rn.textContent = things.name;
      const body = p.querySelector(".rb");
      if (body) {
        body.textContent = "";
        this.#rows = [];
        if (!r.area) {
          add(
            body,
            html`<p class="hint">Add <b>area:</b> (the HA area id) to this room to list its devices and scenes.</p>`,
          );
        }
        if (things.scenes.length) {
          add(body, html`<h4>${t("scenesHeading")}</h4>`);
          const g = document.createElement("div");
          g.className = "rsc";
          // the ones used last, and the way to all of them
          for (const id of few) {
            const b = button(nm(id));
            b.addEventListener("click", () => {
              answer(house, b);
              house.markers.toggle(id);
            });
            g.appendChild(b);
          }
          if (things.scenes.length > SHOW) {
            const b = button(t("allScenes", { n: things.scenes.length }), "all");
            b.addEventListener("click", () => {
              this.#allScenes(things.scenes, things.name);
            });
            g.appendChild(b);
          }
          body.appendChild(g);
        }
        // nothing left over: no heading, and no empty state
        if (things.list.length) add(body, html`<h4>${t("notOnPicture")}</h4>`);
        for (const x of things.list) {
          const row = document.createElement("div");
          row.className = "rrow";
          const ib = document.createElement("button");
          ib.type = "button";
          ib.className = "ri";
          const si = house.icons.item(ib, null, "lamp");
          house.markers.bindTap(ib, x.id);
          const tx = document.createElement("button");
          tx.type = "button";
          tx.className = "rt";
          const nameEl = document.createElement("span");
          nameEl.textContent = x.name;
          const st = document.createElement("small");
          tx.append(nameEl, st);
          tx.addEventListener("click", () => {
            house._moreInfo(x.id);
          });
          row.append(ib, tx);
          body.appendChild(row);
          this.#rows.push({ x, ib, si, st });
        }
      }
    }
    for (const { x, ib, si, st } of this.#rows) {
      const s = h.states[x.id];
      if (si) {
        si.hass = h;
        si.stateObj = s;
      }
      ib.classList.toggle("on", !!s && ON.includes(s.state));
      ib.classList.toggle("unavailable", !s || s.state === "unavailable");
      const v = s
        ? h.formatEntityState
          ? h.formatEntityState(s)
          : s.state
        : t("unavailableState");
      if (st.textContent !== v) st.textContent = v;
    }
  }
}
