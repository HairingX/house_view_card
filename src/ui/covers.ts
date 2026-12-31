/**
 * Curtains, windows and garage doors on the house, a room's curtains chip, and their windows: a
 * room's scenes and every curtain in it, one curtain on its own, roof windows and garage doors.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import type { Hass } from "../core/hass.ts";
import { list, nonEmpty, str, type Point, type Yaml } from "../core/values.ts";
import type { CoverItem } from "../config/card.ts";
import {
  cap,
  coveredNow,
  covered,
  curtainGlyph,
  curtainName,
  doorLook,
  doorPoints,
  fabricMoves,
  fabricNow,
  fabricTarget,
  favorites,
  lastScene,
  moving,
  onlyOpens,
  pointsAttr,
  roomCurtains,
  roomScenes,
  roomState,
  sceneName,
  skyStatus,
  unreachable,
  type Fabric,
} from "../model/covers.ts";
import { controlItems, doName } from "../model/controls.ts";
import type { HouseView } from "./card.ts";
import { answer, press } from "./press.ts";
import { HV, SVGNS } from "./glyphs.ts";
import { paint } from "./lit.ts";
import type { CoverMarker, CurtainPart, Own, RoomChip } from "./types.ts";
import { warn } from "../core/log.ts";
import { t } from "../core/i18n.ts";

/** How long Open is held on a roof window before it opens, in milliseconds. */
const OPEN_HOLD_MS = 1200;

const WIN = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v16H3zm2 2v5h6V6zm8 0v5h6V6zm-8 7v5h6v-5zm8 0v5h6v-5z"/></svg>`;
const SHADE = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v2H3zm1 3h16v11H4zm-1 12h18v2H3z" opacity=".9"/></svg>`;
const GAR = html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 2 9v12h3v-9h14v9h3V9zM7 14h10v2H7zm0 3h10v2H7z"/></svg>`;
const CHK = html`<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z"/></svg>`;
const GLASS = svg`<defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f93b3"/><stop offset="1" stop-color="#45627c"/></linearGradient></defs>`;

/** A garage door's marker, shut or open. */
function garageGlyph(shut: boolean): TemplateResult {
  return html`<svg viewBox="0 0 28 36"><path d="M2 14 14 4l12 10v20H2z" fill="#0b0f15c0" stroke="#f4f7fb" stroke-width="2"/>${shut ? svg`<path d="M6 17h16v15H6z" fill="#f4f7fb"/><path d="M6 21h16M6 25h16M6 29h16" stroke="#0b0f15" stroke-width="1.2"/>` : svg`<path d="M6 17h16v3H6z" fill="#f4f7fb"/>`}</svg>`;
}

/** A window's marker: the panes flat in the frame when shut, the sash tilted out when open. */
function windowGlyph(shut: boolean): TemplateResult {
  return html`<svg viewBox="0 0 28 36">${GLASS}<rect x="2.2" y="2.2" width="23.6" height="31.6" rx="3" fill="${shut ? "#2a3a4b" : "url(#gl)"}" stroke="${HV.frame}" stroke-width="1.8"/>${shut ? svg`<path d="M14 3v30M3 18h22" stroke="${HV.frame}" stroke-width="1.4"/>` : svg`<path d="M5.5 5.5h17l2.5 26h-22z" fill="#8fb7d9" stroke="${HV.frame}" stroke-width="1.4" stroke-linejoin="round"/><path d="M14 5.5v26M4.3 18.8h19.4" stroke="${HV.frame}" stroke-width="1.2"/>`}</svg>`;
}

/** A curtain's marker: the glass, the fabric where it is now, its shadow where it is going. */
function curtainSvg(now: Fabric, to: Fabric): { key: string; glyph: TemplateResult } {
  const g = curtainGlyph(now, to);
  const glyph = html`<svg viewBox="0 0 28 36">${GLASS}<rect x="2.2" y="2.2" width="23.6" height="31.6" rx="3" fill="url(#gl)" stroke="${HV.frame}" stroke-width="1.8"/>${g.shadow ? svg`<rect x="3.1" y="${g.shadow.y}" width="21.8" height="${g.shadow.h}" fill="#0b0f15" opacity=".55"/>` : nothing}${g.h > 0.5 ? svg`<rect x="3.1" y="${g.y}" width="21.8" height="${g.h}" fill="${HV.fabric}"/>${g.stripes.map((y) => svg`<path d="M3.1 ${y}h21.8" stroke="${HV.stripe}" stroke-width=".8"/>`)}` : nothing}<rect x="1" y="1" width="26" height="4" rx="1.6" fill="${HV.frame}"/></svg>`;
  return { key: "curtain " + JSON.stringify(g), glyph };
}

/** A new button. */
function button(text: string, cls?: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  if (cls !== undefined) b.className = cls;
  b.textContent = text;
  return b;
}

/** A new element with a class. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

/**
 * The house's curtains, windows and garage doors, its rooms' curtains chips, and their windows.
 */
export class Covers {
  readonly #house: HouseView;
  /** Every curtain's, window's and garage door's marker, as built. */
  markers: CoverMarker[] = [];
  /** Every curtain, window and garage door in the configuration. */
  items: CoverItem[] = [];
  /** Every room's curtains chip, as built. */
  chips: RoomChip[] = [];
  /** The open window's curtain selection: draws it, and starts it with one curtain picked. */
  #paintSel: (() => void) | undefined;
  #selOn: ((me: CurtainPart) => void) | undefined;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Builds a curtain's, window's or garage door's marker, and a garage door's outline. */
  build(c: CoverItem, own: Own): void {
    const b = own(document.createElement("button"));
    b.type = "button";
    b.className += " cov" + (c.kind === "window" ? " win" : "");
    this.#house._at(b, c.at, c.compact_at);
    // a protected one (a window) opens only from its window, with a long press there
    press(
      this.#house,
      b,
      () => {
        if (c.protect) {
          this.sheet(c, this.room(str(c.cover_room)));
          return;
        }
        answer(this.#house, b);
        this.toggle(c);
      },
      () => {
        this.sheet(c, this.room(str(c.cover_room)));
      },
    );
    let door = null;
    if (c.door || c.room_door) {
      // a garage door drawn over the picture: solid when closed, a faint outline when open
      const s = document.createElementNS(SVGNS, "svg");
      s.setAttribute("class", "door");
      s.setAttribute("viewBox", "0 0 1 1");
      s.setAttribute("preserveAspectRatio", "none");
      const pg = document.createElementNS(SVGNS, "polygon");
      s.appendChild(pg);
      b.classList.add("hasdoor");
      pg.addEventListener("click", () => {
        this.sheet(c, this.room(str(c.cover_room)));
      });
      this.#house._world.appendChild(s);
      door = { svg: s, pg };
    }
    this.#house._world.appendChild(b);
    this.markers.push({ c, b, door });
  }

  /** Shows each garage door's outline where the open room or the plan has one. */
  syncDoors(): void {
    const r = this.#house.rooms.current;
    for (const { c, b, door } of this.markers) {
      if (!door) continue;
      // the door is drawn as it is on every tab; a tap on it works only where its button is
      const pts = doorPoints(c, r ? r.id : null);
      door.svg.style.display = pts ? "" : "none";
      door.pg.style.pointerEvents = b.classList.contains("vis") ? "" : "none";
      if (pts) door.pg.setAttribute("points", pointsAttr(pts));
    }
  }

  /** The curtains chip of a room by its id; one of just its id when it has none, null with no id. */
  room(id: string | undefined): RoomChip | Yaml | null {
    return id ? (this.chips.find((r) => r.id === id) ?? { id, name: id, scenes: [] }) : null;
  }

  /** Builds a room's curtains chip: where the YAML puts it, else beside the room's curtains. */
  buildChip(r: RoomChip, own: Own): void {
    const cs = this.items.filter(
      (c) => c.cover_room === r.id && c.tab === r.tab && c.kind !== "window",
    );
    let at: Point | undefined = r.at;
    let phone: Point | undefined = r.compact_at;
    if (!at) {
      if (!cs.length) {
        warn(`cover_room ${r.id} has no at and no curtains in its tab`);
        return;
      }
      const beside = (pick: (c: CoverItem) => Point): Point => [
        cs.reduce((a, c) => a + pick(c)[0], 0) / cs.length + 0.035,
        cs.reduce((a, c) => a + pick(c)[1], 0) / cs.length,
      ];
      at = beside((c) => c.at);
      // beside the curtains where a phone shows them
      if (cs.some((c) => c.compact_at)) phone = beside((c) => c.compact_at ?? c.at);
    }
    const ch = own(document.createElement("div"));
    ch.className += " croom";
    this.#house._at(ch, at, phone);
    press(
      this.#house,
      ch,
      () => {
        this.sceneSheet(r);
      },
      () => {
        this.sceneSheet(r);
      },
    );
    this.#house._world.appendChild(ch);
    this.chips.push(r);
    r.ch = ch;
  }

  /** A room's scenes, in the given state or Home Assistant's now. */
  scenes(r: Yaml, h?: Hass): string[] {
    return roomScenes(r, (h ?? this.#house._hass)?.states);
  }

  /** A scene's name, without its room's name in front. */
  sceneName(id: string, r?: Yaml): string {
    return sceneName(id, this.#house._hass?.states ?? {}, r);
  }

  /** What a room's chip says of its curtains. */
  roomState(r: RoomChip): string {
    return roomState(r, this.#house._hass?.states ?? {}, this.items);
  }

  /** Opens a covered curtain, window or door, and covers an open one. */
  toggle(c: CoverItem): void {
    // its own open: / close: lists when given (such as the room's scenes), else all the way
    const isCovered = this.covered(c);
    const items = isCovered ? c.open : c.close;
    if (items) {
      void this.#house.controls.run(
        list(items).map((x) =>
          typeof x === "string" ? { entity: x, do: isCovered ? "open" : "close" } : x,
        ),
      );
      return;
    }
    if (c.kind === "window") {
      this.#house._svc("cover", isCovered ? "open_cover" : "close_cover", { entity_id: c.entity });
      return;
    }
    if (isCovered) this.setFabric(c, 0, 0);
    else this.setFabric(c, 0, 1);
  }

  /** Opens a room's window of scenes and curtains. */
  sceneSheet(r: RoomChip): void {
    // the favorite scenes, every curtain in the room, the protected ones apart, all scenes folded
    const body = this.#house.windows.open(r.name, `scenes:${r.id}`);
    const sub = el("span", "sub");
    body.parentElement?.querySelector("h3 span")?.appendChild(sub);
    const favs = this.favorites(r);
    if (favs.length) {
      const g = el("div", "favs");
      body.appendChild(g);
      const btns = favs.map((fv) => {
        const b = document.createElement("button");
        b.type = "button";
        this.#house.icons.draw(b, nonEmpty(fv.icon) ?? this.#house.icons.of("favorite"));
        const l = document.createElement("span");
        const scene = str(fv.scene);
        l.textContent =
          nonEmpty(fv.name) ?? (scene ? this.sceneName(scene, r) : (doName(fv.do) ?? t("scene")));
        b.appendChild(l);
        b.addEventListener("click", () => {
          answer(this.#house, b);
          if (scene) this.scene(scene);
          if (fv.items)
            void this.#house.controls.run(controlItems({}, null, { items: fv.items, do: fv.do }));
        });
        g.appendChild(b);
        return { scene, b };
      });
      this.#house.windows.onRedraw(() => {
        const cur = this.lastScene(r);
        for (const { scene, b } of btns) b.classList.toggle("cur", !!scene && scene === cur);
      });
    }
    const { groups, plain, protect } = roomCurtains(r, this.items);
    if (plain.length) this.winControls(body, plain, groups);
    if (protect.length) this.skyControls(body, protect);
    const all = this.scenes(r).filter((id) => !favs.some((fv) => fv.scene === id));
    if (all.length) {
      const d = el("details", "more");
      paint(
        d,
        html`<summary>${t(favs.length ? "moreScenes" : "scenes", { n: all.length })}</summary>`,
      );
      const g = el("div", "grid");
      d.appendChild(g);
      for (const id of all) {
        const b = button(this.sceneName(id, r));
        b.addEventListener("click", () => {
          answer(this.#house, b);
          this.scene(id);
        });
        g.appendChild(b);
      }
      body.appendChild(d);
    }
    this.#house.windows.onRedraw(() => {
      const state = this.roomState(r);
      sub.textContent = state && state !== r.name ? "· " + state : "";
    });
    this.#house.windows.redraw();
  }

  /** A room's favourite scenes and actions. */
  favorites(r: Yaml): Yaml[] {
    return favorites(r, this.#house._hass?.states ?? {});
  }

  /** The room's scene turned on last, if any. */
  lastScene(r: Yaml): string | null {
    return lastScene(r, this.#house._hass?.states);
  }

  /** Opens one curtain's window, or a group of garage doors', with a way to its room's window. */
  sheet(c: CoverItem, r?: RoomChip | Yaml | null): void {
    const states = this.#house._hass?.states ?? {};
    if (c.kind === "garage") {
      // every garage door of the group in one window, each with its state and controls
      const doors = this.items.filter(
        (x) => x.kind === "garage" && (nonEmpty(x.group) ?? "") === (nonEmpty(c.group) ?? ""),
      );
      this.skyControls(this.#house.windows.open(nonEmpty(c.group_name) ?? t("garageDoors")), doors);
      this.#house.windows.redraw();
      return;
    }
    const id = nonEmpty(c.entity) ?? c.top;
    const name = nonEmpty(c.name) ?? curtainName(states, id, id ?? "");
    const body = this.#house.windows.open(name);
    if (c.protect) this.skyControls(body, [c]);
    else this.winControls(body, [c]);
    const chip = r ? this.chips.find((x) => x === r) : undefined;
    if (chip) {
      const b = button(`${t("allCurtainsOf", { name: chip.name })} ›`, "room");
      b.addEventListener("click", () => {
        this.sceneSheet(chip);
      });
      body.appendChild(b);
    }
    this.#house.windows.redraw();
  }

  /** Adds the controls of roof windows, roof shades and garage doors: Close, Stop, and Open held. */
  skyControls(host: HTMLElement, covers: readonly CoverItem[]): void {
    // a roof shade, a roof window, a garage door: Close on a tap, Open on a hold, Stop while moving
    const wrap = el("div", "sky" + (host.querySelector(".wins, .favs") ? " sep" : ""));
    host.appendChild(wrap);
    const parts = covers.map((c) => {
      const tile = el("div", "tile");
      const friendly = this.#house._hass?.states[c.entity ?? ""]?.attributes.friendly_name;
      const nm = nonEmpty(c.name) ?? cap(nonEmpty(friendly) ?? c.entity ?? "");
      const name = document.createElement("span");
      name.textContent = nm;
      const st = el("span", "st");
      const sn = el("div", "sn");
      const row = el("div", "row");
      paint(
        tile,
        html`<div class="hd">${c.kind === "window" ? WIN : c.kind === "garage" ? GAR : SHADE}${name}${st}</div>${sn}${row}`,
      );
      const close = button(t("closeAction"));
      close.addEventListener("click", () => {
        answer(this.#house, close);
        this.#house._svc("cover", "close_cover", { entity_id: c.entity });
      });
      const stop = button(t("stopAction"));
      stop.addEventListener("click", () => {
        answer(this.#house, stop);
        this.#house._svc("cover", "stop_cover", { entity_id: c.entity });
      });
      const open = document.createElement("button");
      open.type = "button";
      open.className = "hold";
      paint(
        open,
        html`<span class="fill"></span>${t("openAction")}<small>${t("holdHint")}</small>`,
      );
      let tm: ReturnType<typeof setTimeout> | undefined;
      const end = (): void => {
        clearTimeout(tm);
        open.classList.remove("holding");
      };
      open.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        open.classList.add("holding");
        tm = setTimeout(() => {
          end();
          if (open.disabled) return;
          answer(this.#house, open);
          this.#house._svc("cover", "open_cover", { entity_id: c.entity });
        }, OPEN_HOLD_MS);
      });
      for (const ev of ["pointerup", "pointerleave", "pointercancel"])
        open.addEventListener(ev, end);
      open.addEventListener("contextmenu", (e) => {
        e.preventDefault();
      });
      row.append(close, stop, open);
      wrap.appendChild(tile);
      return () => {
        const s = this.#house._hass?.states[c.entity ?? ""];
        const isMoving = moving(s);
        stop.hidden = !isMoving;
        close.disabled = open.disabled = unreachable(s);
        st.textContent = skyStatus(s);
        const since = isMoving ? "" : this.#house.markers.since(s);
        if (sn.textContent !== since) sn.textContent = since;
      };
    });
    this.#house.windows.onRedraw(() => {
      parts.forEach((p) => {
        p();
      });
    });
  }

  /** Where a curtain's fabric is now, top and bottom, from 0 to 1. */
  fabricNow(c: CoverItem): [number, number] {
    const [a, b] = fabricNow(c, this.#house._hass?.states);
    return [a, b];
  }

  /** Where a curtain's fabric is going, top and bottom, from 0 to 1. */
  fabric(c: CoverItem): [number, number] {
    const [a, b] = fabricTarget(c, this.#house._hass?.states);
    return [a, b];
  }

  /** Turns a scene on. */
  scene(id: string | undefined): void {
    if (id) this.#house._svc("scene", "turn_on", { entity_id: id });
  }

  /** Moves a curtain's fabric to top a and bottom b, from 0 to 1. */
  setFabric(c: CoverItem, a: number, b: number): void {
    const delay = this.#house._config.background.tdbu_delay * 1000;
    for (const m of fabricMoves(c, a, b, this.#house._hass?.states)) {
      const send = (): void => {
        if (onlyOpens(this.#house._hass?.states, m.entity))
          this.#house._svc("cover", m.position >= 50 ? "open_cover" : "close_cover", {
            entity_id: m.entity,
          });
        else
          this.#house._svc("cover", "set_cover_position", {
            entity_id: m.entity,
            position: m.position,
          });
      };
      if (m.when === "now") send();
      else setTimeout(send, m.when === "later" ? delay : 0);
    }
  }

  /** Whether a curtain covers its window now. */
  coveredNow(c: CoverItem): boolean {
    return coveredNow(c, this.#house._hass?.states);
  }

  /** Whether a curtain covers its window once it has moved. */
  covered(c: CoverItem): boolean {
    return covered(c, this.#house._hass?.states);
  }

  /**
   * Adds curtains to drag, and windows to open, in their groups; several curtains move together
   * once selected.
   */
  winControls(
    host: HTMLElement,
    covers: readonly CoverItem[],
    groups?: readonly { name: string; list: readonly CoverItem[] }[] | null,
  ): void {
    const states = (): Hass | undefined => this.#house._hass;
    const wrap = el("div", "wins" + (groups ? " grouped" : ""));
    host.appendChild(wrap);
    const rowOf = new Map<CoverItem, HTMLElement>();
    // each group: a framed box with its title and a round selector that picks the whole group
    const gsel: {
      g: { name: string; list: readonly CoverItem[] };
      gd: HTMLElement;
      b: HTMLButtonElement;
    }[] = [];
    if (groups)
      for (const g of groups) {
        const gd = el("div", "wgrp");
        const hd = el("div", "wgh");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "gpick";
        b.setAttribute("aria-label", t("selectGroup"));
        paint(hd, html`<span>${g.name || t("other")}</span>${b}`);
        const row = el("div", "wrow");
        gd.append(hd, row);
        wrap.appendChild(gd);
        for (const c of g.list) rowOf.set(c, row);
        gsel.push({ g, gd, b });
      }
    const dest = (c: CoverItem): HTMLElement => rowOf.get(c) ?? wrap;
    // several curtains at once: Select, tap the names, then drag (or Open / Close) one of them -
    // the others follow; a window cannot move with them
    const curtains: CurtainPart[] = [];
    const mov = (): CurtainPart[] => curtains;
    const sel = new Set<CurtainPart>();
    const fabrics = covers.filter((x) => x.kind !== "window").length;
    if (fabrics > 1) {
      const tools = el("div", "wsel");
      const pickRow = document.createElement("span");
      pickRow.className = "pick";
      pickRow.hidden = true;
      const allBtn = button(t("all"));
      allBtn.dataset.s = "all";
      pickRow.appendChild(allBtn);
      const info = document.createElement("small");
      info.hidden = true;
      const goLabel = document.createElement("span");
      goLabel.textContent = t("select");
      const go = document.createElement("button");
      go.type = "button";
      go.className = "go";
      paint(go, html`${CHK}${goLabel}`);
      tools.append(pickRow, info, go);
      host.insertBefore(tools, wrap);
      const exact = (): boolean => mov().every((p) => sel.has(p));
      const paintSel = (): void => {
        const on = wrap.classList.contains("selecting");
        goLabel.textContent = on ? t("done") : t("select");
        go.classList.toggle("on", on);
        host.classList.toggle("selmode", on);
        // with groups, their own selectors pick (two groups = all)
        pickRow.hidden = !on || gsel.length > 0;
        info.hidden = !on;
        allBtn.classList.toggle("cur", sel.size > 0 && exact());
        for (const x of gsel) {
          const ps = mov().filter((p) => x.g.list.includes(p.c));
          const n = ps.filter((p) => sel.has(p)).length;
          x.b.className = "gpick" + (n && n === ps.length ? " on" : n ? " some" : "");
          x.gd.classList.toggle("picked", !!n && n === ps.length);
        }
        const mixed =
          [...sel].some((p) => p.c.kind === "tdbu") && [...sel].some((p) => p.c.kind !== "tdbu");
        info.textContent = !sel.size
          ? t("tapCurtains")
          : t(mixed ? "selectedMixed" : "selected", { n: sel.size });
        for (const p of mov()) p.w.classList.toggle("picked", sel.has(p));
      };
      allBtn.addEventListener("click", () => {
        const was = exact();
        sel.clear();
        if (!was) mov().forEach((p) => sel.add(p));
        paintSel();
      });
      go.addEventListener("click", () => {
        const on = !wrap.classList.contains("selecting");
        wrap.classList.toggle("selecting", on);
        if (!on) sel.clear();
        paintSel();
      });
      for (const x of gsel)
        x.b.addEventListener("click", () => {
          // the group's selector: the whole group on or off, and selecting starts
          const ps = mov().filter((p) => x.g.list.includes(p.c));
          const all = ps.every((p) => sel.has(p));
          if (!wrap.classList.contains("selecting")) {
            wrap.classList.add("selecting");
            sel.clear();
          }
          for (const p of ps) {
            if (all) sel.delete(p);
            else sel.add(p);
          }
          paintSel();
        });
      this.#paintSel = paintSel;
      this.#selOn = (me) => {
        if (!wrap.classList.contains("selecting")) {
          wrap.classList.add("selecting");
          sel.clear();
        }
        sel.add(me);
        paintSel();
      };
    }
    const pick = (me: CurtainPart): boolean => {
      if (!wrap.classList.contains("selecting")) return false;
      if (sel.has(me)) sel.delete(me);
      else sel.add(me);
      this.#paintSel?.();
      return true;
    };
    const group = (me: CurtainPart): CurtainPart[] => (sel.has(me) ? [...sel] : [me]);
    const syncs = covers.map((c): (() => void) => {
      const w = el("div", "win");
      if (c.kind === "window") {
        // the same glass and frame as its curtains, the sash tilted out when it is open
        const pane = el("div", "frame wpane");
        paint(pane, html`<i class="mull"></i><i class="sash"></i>`);
        const label = el("div", "wn");
        const friendly = states()?.states[c.entity ?? ""]?.attributes.friendly_name;
        label.textContent = nonEmpty(friendly) ?? c.entity ?? "";
        const row = el("div", "row");
        for (const [word, sv] of [
          ["openAction", "open_cover"],
          ["closeAction", "close_cover"],
        ] as const) {
          const b = button(t(word));
          b.addEventListener("click", () => {
            this.#house._svc("cover", sv, { entity_id: c.entity });
          });
          row.appendChild(b);
        }
        const wsn = el("small", "sn");
        label.appendChild(wsn);
        w.append(pane, label, row);
        dest(c).appendChild(w);
        return () => {
          const s = states()?.states[c.entity ?? ""];
          const op = s?.state === "open";
          for (const b of row.querySelectorAll("button")) b.disabled = unreachable(s);
          pane.classList.toggle("open", op);
          const since = unreachable(s) ? t("unavailable") : this.#house.markers.since(c.entity);
          if (wsn.textContent !== since) wsn.textContent = since;
        };
      }
      const fr = el("div", "frame");
      const clip = el("div", "clip");
      const fab = el("div", "fab");
      const ghost = el("div", "ghost");
      // the shadow under the curtain shows only where it goes beyond it
      clip.append(ghost, fab);
      fr.append(clip);
      const nows = (c.kind === "tdbu" ? [0, 1] : [1]).map((i) => {
        const n = el("div", "now");
        n.dataset.i = String(i);
        fr.appendChild(n);
        return { n, i };
      });
      const hs = (c.kind === "tdbu" ? ["a", "b"] : ["b"]).map((k) => {
        const h = el("div", "h");
        h.dataset.k = k;
        const b = document.createElement("b");
        paint(h, html`<i></i>${b}`);
        fr.appendChild(h);
        return { h, k, b };
      });
      // the fabric is where the curtain is now, as one would see it in the room; the handles show
      // where it is going, and while dragging the fabric follows the finger as a preview
      let cur: Fabric = this.fabric(c);
      let nowF: Fabric = this.fabricNow(c);
      let drag: string | null = null;
      const draw = (): void => {
        fab.style.top = `${String(nowF[0] * 100)}%`;
        fab.style.height = `${String((nowF[1] - nowF[0]) * 100)}%`;
        ghost.style.top = `${String(cur[0] * 100)}%`;
        ghost.style.height = `${String(Math.max(0, cur[1] - cur[0]) * 100)}%`;
        w.classList.toggle("dragging", !!drag);
        for (const { h, k, b } of hs) {
          h.classList.toggle("on", k === drag);
          b.textContent = t("percentOpen", { p: Math.round((1 - (cur[1] - cur[0])) * 100) });
        }
        for (const { h, k } of hs) h.style.top = `${String((k === "a" ? cur[0] : cur[1]) * 100)}%`;
      };
      const ids = [c.entity, c.top, c.bottom].filter((id): id is string => !!id);
      let refs: unknown[] | null = null;
      const fsn = el("small", "sn");
      const me: CurtainPart = {
        c,
        w,
        moved: false,
        show: (f) => {
          cur = [f[0], f[1]];
          w.classList.add("moving");
          draw();
        },
        // a mixed selection moves the edge being dragged on every curtain that has it: the bottom
        // on all of them, the top only on top-down bottom-up ones; each keeps its other edge
        edge: (k, y) => {
          if (k === "a" && c.kind !== "tdbu") return;
          cur = k === "a" ? [Math.min(y, cur[1]), cur[1]] : [cur[0], Math.max(y, cur[0])];
          me.moved = true;
          w.classList.add("moving");
          draw();
        },
        cur: () => cur,
        // like Home Assistant's own position slider, it takes the target again only when this
        // cover's state changes, so after a drag the handles keep the new value until it reports
        sync: () => {
          const now0 = ids.map((id) => states()?.states[id]);
          const changed = !refs || now0.some((o, i) => o !== refs?.[i]);
          if (!drag && changed) {
            refs = now0;
            cur = this.fabric(c);
          }
          const now = this.fabricNow(c);
          const away = Math.abs(now[0] - cur[0]) > 0.03 || Math.abs(now[1] - cur[1]) > 0.03;
          const gone = now0.every(unreachable);
          for (const b of row.querySelectorAll("button")) b.disabled = gone;
          const sn = gone ? t("unavailable") : this.#house.markers.sinceOf(ids);
          if (fsn.textContent !== sn) fsn.textContent = sn;
          nowF = now;
          draw();
          w.classList.toggle("moving", !drag && away);
          for (const { n, i } of nows) {
            n.style.top = `${String((i === 0 ? now[0] : now[1]) * 100)}%`;
            n.hidden = true;
          }
        },
      };
      curtains.push(me);
      let lp: ReturnType<typeof setTimeout> | null = null;
      let lpY = 0;
      fr.addEventListener("pointerdown", (e) => {
        if (ids.every((id) => unreachable(states()?.states[id]))) return;
        // a long press without moving picks this curtain and starts selecting
        if (fabrics > 1) {
          lpY = e.clientY;
          const before: Fabric = [cur[0], cur[1]];
          if (lp !== null) clearTimeout(lp);
          lp = setTimeout(() => {
            lp = null;
            drag = null;
            cur = before;
            vibrate(15);
            this.#selOn?.(me);
            draw();
          }, 480);
        }
        const rect = fr.getBoundingClientRect();
        const y = (e.clientY - rect.top) / rect.height;
        drag = c.kind === "tdbu" ? (Math.abs(y - cur[0]) < Math.abs(y - cur[1]) ? "a" : "b") : "b";
        fr.setPointerCapture(e.pointerId);
        e.preventDefault();
        vibrate(8);
        draw();
      });
      fr.addEventListener("pointermove", (e) => {
        if (lp !== null && Math.abs(e.clientY - lpY) > 6) {
          clearTimeout(lp);
          lp = null;
        }
        if (!drag) return;
        const rect = fr.getBoundingClientRect();
        const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        if (drag === "a") cur = [Math.min(y, cur[1]), cur[1]];
        else cur = [cur[0], Math.max(y, cur[0])];
        draw();
        // the others' shadows follow live
        for (const p of group(me)) if (p !== me) p.edge(drag, drag === "a" ? cur[0] : cur[1]);
      });
      fr.addEventListener("pointerup", () => {
        if (lp !== null) clearTimeout(lp);
        lp = null;
        if (drag) {
          for (const p of group(me)) {
            if (p !== me) p.edge(drag, drag === "a" ? cur[0] : cur[1]);
            if (p === me || p.moved) {
              this.setFabric(p.c, p.cur()[0], p.cur()[1]);
              p.moved = false;
            }
          }
          drag = null;
          draw();
        }
      });
      const label = el("div", "wn");
      label.addEventListener("click", () => {
        pick(me);
      });
      const chk = el("i", "chk");
      chk.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        pick(me);
      });
      fr.appendChild(chk);
      label.textContent = curtainName(
        states()?.states ?? {},
        nonEmpty(c.top) ?? c.entity,
        nonEmpty(c.entity) ?? c.top ?? "",
      );
      const row = el("div", "row");
      for (const [word, f] of [
        ["openAction", [0, 0]],
        ["closeAction", [0, 1]],
      ] as const) {
        const b = button(t(word));
        b.addEventListener("click", () => {
          for (const p of group(me)) {
            p.show(f);
            this.setFabric(p.c, f[0], f[1]);
          }
        });
        row.appendChild(b);
      }
      label.appendChild(fsn);
      w.append(fr, label, row);
      dest(c).appendChild(w);
      draw();
      return me.sync;
    });
    this.#house.windows.onRedraw(() => {
      syncs.forEach((s) => {
        s();
      });
    });
  }

  /** Draws every marker and chip as Home Assistant has them, and the open window. */
  render(): void {
    for (const r of this.chips) {
      const chip = this.roomState(r) + " ▾";
      if (r.ch && r.ch.textContent !== chip) r.ch.textContent = chip;
    }
    for (const { c, b, door } of this.markers) {
      const isCovered = this.coveredNow(c);
      if (door) {
        const look = doorLook(
          this.#house._hass?.states[c.entity ?? ""],
          b.classList.contains("dim"),
        );
        door.svg.setAttribute("class", look.cls);
        if (look.closed !== null) door.pg.style.setProperty("--o", String(look.closed));
        else door.pg.style.removeProperty("--o");
      }
      let key: string;
      let glyph: TemplateResult;
      if (c.kind === "garage") {
        key = `garage ${String(isCovered)}`;
        glyph = garageGlyph(isCovered);
      } else if (c.kind === "window") {
        key = `window ${String(isCovered)}`;
        glyph = windowGlyph(isCovered);
      } else ({ key, glyph } = curtainSvg(this.fabricNow(c), this.fabric(c)));
      if (b.dataset.g !== key) {
        b.dataset.g = key;
        paint(b, glyph);
      }
      b.title = this.#house.markers.name(c);
    }
    this.#house.windows.redraw();
  }
}

/** A short buzz, where the device has one. */
function vibrate(ms: number): void {
  try {
    navigator.vibrate(ms);
  } catch {
    // no haptics
  }
}
