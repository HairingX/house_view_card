/**
 * Rooms: a tap on a room's floor opens its own picture, grown out of the plan, with every marker
 * of the room moved to where it is in it; and back to the plan.
 *
 * @packageDocumentation
 */

import { nonEmpty, point, type Point } from "../core/values.ts";
import type { Item, LightItem } from "../config/card.ts";
import { readWindow } from "../config/windows.ts";
import type { RoomPack } from "../config/manifest.ts";
import * as model from "../model/rooms.ts";
import type { HouseView } from "./card.ts";
import { SVGNS } from "./glyphs.ts";
import { layerAt } from "./layers.ts";
import { RoomPanel } from "./room-panel.ts";
import type { Room } from "./types.ts";
import { warn } from "../core/log.ts";

/** The numbers of a crop, when the value is a list of numbers. */
function cropOf(v: unknown): readonly number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const xs: unknown[] = v;
  return xs.every((x): x is number => typeof x === "number") ? xs : undefined;
}

/** A room's outline, when it is a list of at least three points. */
function outlineOf(v: unknown): readonly Point[] | undefined {
  if (!Array.isArray(v) || v.length < 3) return undefined;
  const xs: unknown[] = v;
  return xs.map((q) => point(q) ?? [NaN, NaN]);
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Makes the browser lay the element out now, so that a transition starts from where it is. */
function reflow(el: HTMLElement): number {
  return el.offsetWidth;
}

/** The house's rooms: their pictures and tap zones on the plan, and the one open, if any. */
export class Rooms {
  readonly #house: HouseView;
  /** Every room with an outline, once the house is built. */
  list: Room[] | undefined;
  /** The room open. */
  current: Room | null = null;
  /** Whether the open room shows everything on its floor, not only what it shows simply. */
  showAll = false;
  /** The open room's panel. */
  readonly panel: RoomPanel;
  #shown: ReadonlySet<string> = new Set();
  #hasExtra = false;
  #opening = false;
  #morphT: ReturnType<typeof setTimeout> | undefined;

  constructor(house: HouseView) {
    this.#house = house;
    this.panel = new RoomPanel(house, this);
  }

  /** The entities the open room shows; none while no room is open. */
  get shown(): ReadonlySet<string> {
    return this.#shown;
  }

  /** Whether the open room has anything it shows only with All. */
  get hasExtra(): boolean {
    return this.#hasExtra;
  }

  /** Builds every room's pictures and the tap zones on its floor. */
  build(nightFilter: string): void {
    const h = this.#house;
    const packs = new Map((h._m.rooms ?? []).map((r) => [r.id, r]));
    const rooms = h._config.rooms
      .map((r): Room | null => {
        const pk: RoomPack = packs.get(r.id) ?? {};
        const outline = outlineOf([r.outline, pk.outline].find(Boolean));
        if (!outline) {
          warn(`room ${r.id} has no outline (house pack or outline:)`);
          return null;
        }
        return { ...r, outline, crop: cropOf(r.crop) ?? pk.crop, pack: pk };
      })
      .filter((r): r is Room => r !== null);
    this.list = rooms;
    if (!rooms.length) return;
    for (const r of rooms) {
      const pk = r.pack;
      if (!pk.day && !pk.night) continue;
      const c = pk.room ? [0, 0, 1, 1] : (r.crop ?? model.polyBox(r.outline));
      const [c0 = NaN, c1 = NaN, c2 = NaN, c3 = NaN] = c;
      const box = document.createElement("div");
      box.className = "rimg" + (pk.room ? " top" : "");
      Object.assign(box.style, {
        left: String(c0 * 100) + "%",
        top: String(c1 * 100) + "%",
        width: String((c2 - c0) * 100) + "%",
        height: String((c3 - c1) * 100) + "%",
      });
      const ni = document.createElement("img");
      const di = document.createElement("img");
      ni.alt = di.alt = "";
      ni.style.filter = pk.night ? nightFilter : "brightness(.38) saturate(.75)";
      di.className = "day";
      di.style.opacity = String(h._day ?? 0);
      box.append(ni, di);
      const day = pk.day ?? "";
      const srcs: [HTMLImageElement, string][] = [
        [ni, nonEmpty(pk.night) ?? day],
        [di, day],
      ];
      r.imgs = { box, di, srcs };
      // the room's own light layers join the plan's: the same light, brightness and colour
      for (const rl of pk.lights ?? []) {
        const g = h._glows?.find((x) => x.l.entity === rl.entity);
        if (!g) continue;
        for (const image of typeof rl.image === "string" ? [rl.image] : rl.image) {
          const img = document.createElement("img");
          img.className = "layer";
          img.alt = "";
          box.appendChild(img);
          srcs.push([img, layerAt(img, image, pk.size)]);
          g.parts.push({ img, fid: g.parts[0]?.fid ?? null, cm: null });
        }
      }
      h._world.appendChild(box);
    }
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "rhit");
    svg.setAttribute("viewBox", "0 0 1 1");
    svg.setAttribute("preserveAspectRatio", "none");
    for (const r of rooms) {
      const p = document.createElementNS(SVGNS, "polygon");
      p.setAttribute("points", r.outline.map((q) => q.join(",")).join(" "));
      p.addEventListener("pointerdown", () => void this.prep(r));
      p.addEventListener("click", () => {
        this.tap(r);
      });
      svg.appendChild(p);
    }
    h._world.appendChild(svg);
    // so that a room opens, and grows out of the plan, with its picture ready
    setTimeout(() => {
      for (const r of this.list ?? []) {
        if (r.imgs && !r.imgs.loaded) {
          for (const [img, src] of r.imgs.srcs) img.src = h._img(src);
          r.imgs.loaded = true;
        }
      }
    }, 4000);
  }

  /** Whether a point on the plan is inside an outline, give or take a tolerance. */
  inside(pt: Point, poly: readonly Point[], tol?: number): boolean {
    return model.inRoom(pt, poly, tol);
  }

  /** Where a point on the plan, at a height, is in the room's world. */
  toWorld(r: Room, at: Point, z: number): [number, number, number] {
    return model.planToWorld(r.pack, at, z);
  }

  /** Where a point of the room's world is in its own picture. */
  toRoom(r: Room, w: readonly number[]): [number, number] {
    return model.worldToRoom(r.pack, w);
  }

  /** Where a point of the room's own picture, at a height, is on the plan. */
  toPlan(r: Room, uv: Point, z: number): [number, number] {
    return model.roomToPlan(r.pack, uv, z);
  }

  /** Moves every marker shown in a room with its own picture to where it is in that picture. */
  place(r: Room): void {
    const h = this.#house;
    const lit = new Map((r.pack.lights ?? []).map((l) => [l.entity, l]));
    for (const { el } of h._els) {
      if (!el.classList.contains("vis") || el._roomItem) continue;
      const it = el._hv;
      const l = it?.type === "light" && it.entity !== undefined ? lit.get(it.entity) : undefined;
      if (l?.inside === false) {
        el.classList.remove("vis"); // its lamps are in the next room
        continue;
      }
      if (el._ra) {
        // already placed, on Simple or All again
        h._at(el, el._ra);
        continue;
      }
      // its point on the plan, not where a phone shows it
      const plan: Point = el._hvAt?.[0] ?? [
        parseFloat(el.style.left) / 100,
        parseFloat(el.style.top) / 100,
      ];
      let ra = it?.room_at ?? l?.at;
      if (!ra) {
        const z = it?.z == null ? 1 : Number(it.z);
        const w = this.toWorld(r, plan, z);
        const wall = it?.type === "cover" && it.z == null ? model.onWall(r.pack, w) : null;
        // a curtain stands on the floor just inside its wall, so that it reads as hanging in front
        // of the window, not in the wall
        ra = this.toRoom(
          r,
          wall
            ? [wall.p[0] + wall.n[0] * 0.2, wall.p[1] + wall.n[1] * 0.2, r.pack.floor_z ?? 0]
            : w,
        );
      }
      el._plan = [el.style.left, el.style.top];
      el._ra = ra;
      h._at(el, ra);
    }
  }

  /** Moves the open room's markers apart where they overlap; what was placed by hand stays put. */
  spread(): void {
    const h = this.#house;
    if (!this.current) return;
    const wr = h._world.getBoundingClientRect();
    if (!wr.width) return;
    const ms = h._els
      .map(({ el }) => el)
      .filter((el) => el.classList.contains("vis") && el.style.left)
      .map((el) => {
        const b = el.getBoundingClientRect();
        const a = el._ra ?? [parseFloat(el.style.left) / 100, parseFloat(el.style.top) / 100];
        return {
          el,
          x: a[0] * wr.width,
          y: a[1] * wr.height,
          w: b.width / 2 + 3,
          h: b.height / 2 + 3,
          // placed by hand: it stays put
          fixed: !!(el._hv?.room_at ?? el._roomItem),
        };
      });
    for (let n = 0; n < 40; n++) {
      let moved = false;
      for (const [i, a] of ms.entries()) {
        for (const b of ms.slice(i + 1)) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const ox = a.w + b.w - Math.abs(dx);
          const oy = a.h + b.h - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          if (a.fixed && b.fixed) continue;
          // only what was placed by itself moves out of the way, along the shorter way out
          const fa = a.fixed ? 0 : b.fixed ? 1 : 0.5;
          const fb = 1 - fa;
          if (ox < oy) {
            const s = (dx >= 0 ? 1 : -1) * ox;
            a.x -= s * fa;
            b.x += s * fb;
          } else {
            const s = (dy >= 0 ? 1 : -1) * oy;
            a.y -= s * fa;
            b.y += s * fb;
          }
        }
      }
      if (!moved) break;
    }
    for (const m of ms) h._at(m.el, [m.x / wr.width, m.y / wr.height]);
  }

  /** The entities an item shows. */
  itemIds(it: Item): string[] {
    const h = this.#house;
    return model.itemIds(it, h._config.ev, h._hass?.states);
  }

  #load(r: Room): void {
    if (r.imgs && !r.imgs.loaded) {
      for (const [img, src] of r.imgs.srcs) {
        img.decoding = "async";
        img.src = this.#house._img(src);
      }
      r.imgs.loaded = true;
    }
  }

  /** Loads a room's pictures, settled once those it opens with are decoded or have failed. */
  prep(r: Room): Promise<unknown> {
    this.#load(r);
    if (!r.imgs) return Promise.resolve();
    const want = r.imgs.srcs
      .map(([img]) => img)
      .filter((img) => !img.classList.contains("layer") || img.classList.contains("lit"));
    return Promise.all(want.map((img) => img.decode().catch(() => undefined)));
  }

  /** Loads the rooms' pictures one after another, from a few seconds on. */
  preload(): void {
    const list = (this.list ?? []).filter((r) => r.imgs && !r.imgs.loaded);
    let i = 0;
    const next = (): void => {
      const r = list[i++];
      if (!r || !this.#house.isConnected) return;
      this.#load(r);
      setTimeout(next, 700);
    };
    setTimeout(next, 4000);
  }

  /**
   * Answers a tap on a room's floor: opens the room, or on a phone, in a tab with lamps in the room,
   * the room's lamps as big tiles.
   */
  tap(r: Room): void {
    // the lamps on the plan are too small to hit on a phone, and the room took the tap
    const l = this.#house._compact ? this.lamps(r) : [];
    if (l.length) void this.openLights(r);
    else this.openSoon(r);
  }

  /**
   * Whether an item is out of the house: unavailable, and allowed to leave while it is, such as a
   * plug taken out of the wall. Anything else unavailable stays in sight as a fault.
   */
  gone(it: Item): boolean {
    const id = nonEmpty(it.entity) ?? this.itemIds(it)[0];
    if (!id) return false;
    const s = this.#house._hass?.states[id];
    if (s && s.state !== "unavailable") return false;
    return it.hide_unavailable === true || this.seasonal(id);
  }

  /** Whether an entity has the label `ui.hide_unavailable_label` names. */
  seasonal(id: string): boolean {
    const h = this.#house;
    const lb = h._config.ui.hide_unavailable_label;
    return !!lb && model.labels(h._hass, id).includes(lb);
  }

  /** A room's name: the configuration's, else its Home Assistant area's, else its id. */
  name(r: Room): string {
    return model.roomName(this.#house._hass, r);
  }

  /** The open tab's lamps in a room that are there to switch. */
  lamps(r: Room): LightItem[] {
    const h = this.#house;
    const t = h._config.tabs.find((x) => x.id === h._mode);
    return (t?.items ?? []).filter(
      (it): it is LightItem =>
        it.type === "light" &&
        !!it.entity &&
        !this.gone(it) &&
        this.inside((h._compact ? it.compact_at : undefined) ?? it.at, r.outline),
    );
  }

  /** Opens a window with a room's lamps as big tiles. */
  async openLights(r: Room): Promise<void> {
    const h = this.#house;
    const l = this.lamps(r);
    const first = l[0];
    if (!first) return;
    (await h.windows.content()).openWindow(
      h,
      r.id,
      readWindow({
        title: this.name(r),
        blocks: [
          {
            type: "lamps",
            room: r.id,
            items: l.map((it) => ({ entity: it.entity, name: h.markers.name(it), icon: it.icon })),
          },
        ],
      }),
      nonEmpty(first.entity),
      { key: () => `lights:${r.id}` },
    );
  }

  /** Opens a room once its pictures are ready, at most a third of a second later. */
  openSoon(r: Room): void {
    if (this.#opening) return;
    this.#opening = true;
    void Promise.race([this.prep(r), new Promise((ok) => setTimeout(ok, 350))]).then(() => {
      this.#opening = false;
      this.open(r);
    });
  }

  /**
   * Opens a room: its own picture, or the plan zoomed into it, with what is on its floor and its
   * panel. Unless quiet, it grows out of its floor on the plan. A tap beside an open panel only
   * closes the panel, and an open window keeps the room shut.
   */
  open(r: Room, quiet?: boolean): void {
    const h = this.#house;
    if (h.controls.panel) {
      h.controls.close();
      return;
    }
    if (h.windows.el) return;
    const anim = !quiet && this.#animates(r);
    const planPts = anim ? model.planPts(r.pack, h._world.getBoundingClientRect()) : null;
    this.showAll = false; // every room opens simple
    this.current = r;
    h._card.classList.add("roomview");
    h._modes.classList.add("inroom");
    h._card.classList.toggle("roomtop", !!r.pack.room);
    if (r.imgs) {
      this.#load(r);
      r.imgs.box.classList.add("on");
    }
    if (r.pack.room) {
      // its own camera straight above the room: the whole picture, every marker where it is in it
      h._view = { width: r.pack.size?.[0] ?? NaN, height: r.pack.size?.[1] ?? NaN };
      h._crop = { min: [0, 0, 1, 1], max: [0, 0, 1, 1] };
    } else {
      // no picture of its own: the plan, zoomed into the room
      const [b0, b1, b2, b3] = model.polyBox(r.outline);
      const mg = 0.01;
      const max = r.crop ?? [
        Math.max(0, b0 - 0.04),
        Math.max(0, b1 - 0.04),
        Math.min(1, b2 + 0.04),
        Math.min(1, b3 + 0.04),
      ];
      const [m0 = NaN, m1 = NaN, m2 = NaN, m3 = NaN] = max;
      h._crop = {
        min: [
          Math.max(b0 - mg, m0),
          Math.max(b1 - mg, m1),
          Math.min(b2 + mg, m2),
          Math.min(b3 + mg, m3),
        ],
        max: [m0, m1, m2, m3],
      };
    }
    this.showMarkers();
    if (r.pack.room) this.place(r);
    this.panel.build(r);
    h._layout();
    h._render();
    h._armIdle();
    this.spread();
    if (planPts) {
      const rp = model.roomPts(r.pack, h._world.getBoundingClientRect());
      this.#morph(model.fit(rp, planPts), this.#clip(h._stage, rp));
      for (const ms of [560, 1200]) {
        setTimeout(() => {
          h._labFlip();
        }, ms);
      }
    }
    h.address.syncSoon();
  }

  #animates(r: Room): boolean {
    return !!r.pack.room && !!r.pack.floor && !!r.pack.plan && !reducedMotion();
  }

  // the picture is clipped to the room itself, then to its outline grown far past the edges: CSS
  // animates between polygons of the same points
  #clip(el: Element, pts: readonly Point[]): [string, string] {
    const b = el.getBoundingClientRect();
    const loc = pts.map(([x, y]): Point => [x - b.x, y - b.y]);
    return [model.polygon(loc), model.polygon(model.grow(loc))];
  }

  // one CSS transform on the stage: the browser moves a finished layer, so it costs next to nothing
  // on a tablet
  #morph(from: model.Affine, clip: [string, string]): void {
    const stage = this.#house._stage;
    const st = stage.style;
    clearTimeout(this.#morphT);
    st.transformOrigin = "0 0";
    st.willChange = "transform, clip-path";
    st.transition = "none";
    st.transform = model.xf(from, stage.getBoundingClientRect());
    st.clipPath = clip[0];
    reflow(stage);
    st.transition =
      "transform .5s cubic-bezier(.2, .7, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1)";
    st.transform = "";
    st.clipPath = clip[1];
    this.#morphT = setTimeout(() => {
      st.transition = "";
      st.clipPath = "";
      st.willChange = "";
      st.transform = "";
    }, 520);
  }

  /** Leaves the open room: where it grew out of the plan, it shrinks back into its floor. */
  leave(): void {
    const h = this.#house;
    const r = this.current;
    if (!r) return;
    if (!this.#animates(r)) {
      this.close();
      return;
    }
    // the plan is put back at once under a copy of the room's picture, and the copy shrinks into
    // the room's floor on the plan and fades as it lands: no wait, and no flash at the end
    const from = model.roomPts(r.pack, h._world.getBoundingClientRect());
    const sr = h._stage.getBoundingClientRect();
    const cr = h._card.getBoundingClientRect();
    const ghost = h._stage.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, {
      position: "absolute",
      left: String(sr.left - cr.left) + "px",
      top: String(sr.top - cr.top) + "px",
      width: String(sr.width) + "px",
      height: String(sr.height) + "px",
      margin: "0",
      background: "transparent",
      transform: "none",
      transformOrigin: "0 0",
      zIndex: "4",
      pointerEvents: "none",
      willChange: "transform, opacity",
    });
    h._card.appendChild(ghost);
    this.close();
    const to = model.planPts(r.pack, h._world.getBoundingClientRect());
    const f = model.fit(from, to);
    const loc = from.map(([x, y]): Point => [x - sr.x, y - sr.y]);
    ghost.style.clipPath = model.polygon(model.grow(loc));
    reflow(ghost);
    ghost.style.clipPath = model.polygon(loc); // it ends as exactly the room, on its tap zone
    ghost.style.transition =
      "transform .5s cubic-bezier(.3, .1, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1), opacity .2s ease-in .32s";
    ghost.style.transform = model.xf(f, sr);
    ghost.style.opacity = "0";
    setTimeout(() => {
      ghost.remove();
    }, 560);
  }

  /** Closes the open room at once, every marker back on the plan. */
  close(): void {
    const h = this.#house;
    const r = this.current;
    if (!r) return;
    this.current = null;
    h._card.classList.remove("roomview", "roomtop");
    h._modes.classList.remove("inroom");
    r.imgs?.box.classList.remove("on");
    h._view = null;
    for (const { el } of h._els) {
      if (el._plan) {
        el.style.left = el._plan[0];
        el.style.top = el._plan[1];
        el._plan = null;
        el._ra = null;
        if (el._hvAt) h._at(el, el._hvAt[0], el._hvAt[1]);
      }
    }
    this.#shown = new Set();
    h._card.style.padding = "";
    // it slides out as the room shrinks back
    this.panel.remove(this.#animates(r));
    h._setupCrop();
    this.showMarkers();
    h._layout();
    h.address.syncSoon();
  }

  /** Shows the open tab's markers, or the open room's, and the doors that go with them. */
  showMarkers(): void {
    this.#showMarkers();
    this.#house.covers.syncDoors();
  }

  // in a room, everything placed on its floor, each thing once (the first tab that has it)
  #showMarkers(): void {
    const h = this.#house;
    const r = this.current;
    if (!r) {
      for (const { tab, el } of h._els) el.classList.toggle("vis", tab === h._mode);
      return;
    }
    const seen = new Map<string, unknown>();
    const shown = new Set<string>();
    this.#shown = shown;
    const areas = model.roomAreas(r);
    let extra = false;
    for (const { el } of h._els) {
      const it = el._hv;
      // its place on the plan: in a room it is drawn elsewhere
      const pl = el._hvAt
        ? el._hvAt[0].map((v) => String(v * 100) + "%")
        : (el._plan ?? [el.style.left, el.style.top]);
      const x = parseFloat(pl[0]);
      const y = parseFloat(pl[1]);
      if (el._roomItem) {
        const mine = el._roomItem === r.id;
        if (mine && it) {
          for (const id of this.itemIds(it)) shown.add(id);
          if (this.#extra(it)) extra = true;
        }
        el.classList.toggle("vis", mine && (this.showAll || !this.#extra(it)));
        continue;
      }
      // in the room's HA area (also a curtain drawn just outside the wall on the plan), or on its
      // floor on the plan unless HA puts it in another area, such as a sensor right behind a wall
      const ar = it
        ? this.itemIds(it)
            .map((id) => model.areaOf(h._hass, id))
            .filter(Boolean)
        : [];
      // room_view puts it in that room only: a sensor above a door, on the plan inside the next room
      const rv = it?.room_view;
      const own = rv && this.list?.some((q) => q.id === rv) ? rv === r.id : null;
      let on =
        !!it &&
        !["camera", "waste", "ev"].includes(it.type) &&
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        (own ??
          (ar.some((a) => areas.includes(a)) ||
            (this.inside([x / 100, y / 100], r.outline) && (!ar.length || !areas.length))));
      const k = on && it ? model.itemKey(it) : "";
      if (k) {
        if (seen.has(k) && seen.get(k) !== it) on = false;
        else seen.set(k, it);
      }
      if (on && it) {
        for (const id of this.itemIds(it)) shown.add(id);
        if (this.#extra(it)) extra = true;
      }
      el.classList.toggle("vis", on && (this.showAll || !this.#extra(it)));
    }
    this.#hasExtra = extra;
  }

  #extra(it: Item | undefined): boolean {
    return model.roomExtra(it, this.#house._config.ui);
  }
}
