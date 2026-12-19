/**
 * Rooms: a tap on a room's floor opens its own picture, grown out of the plan, with every marker
 * of the room moved to where it is in it; and back to the plan.
 *
 * @packageDocumentation
 */

import { nonEmpty, point, type Point } from "../core/values.ts";
import type { LightItem } from "../config/card.ts";
import { readWindow } from "../config/windows.ts";
import type { RoomPack } from "../config/manifest.ts";
import * as model from "../model/rooms.ts";
import { HouseView } from "./card.ts";
import { SVGNS } from "./glyphs.ts";
import { layerAt } from "./layers.ts";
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

type Methods = Pick<
  HouseView,
  | "_buildRooms"
  | "_polyBox"
  | "_inRoom"
  | "_planToWorld"
  | "_worldToRoom"
  | "_onWall"
  | "_roomToPlan"
  | "_placeInRoom"
  | "_spreadRoom"
  | "_areaOf"
  | "_itemKey"
  | "_itemIds"
  | "_roomLoad"
  | "_roomPrep"
  | "_preloadRooms"
  | "_roomTap"
  | "_gone"
  | "_seasonal"
  | "_labels"
  | "_roomName"
  | "_roomLamps"
  | "_openLights"
  | "_openRoomSoon"
  | "_openRoom"
  | "_animOk"
  | "_roomPts"
  | "_planPts"
  | "_clipPolys"
  | "_fit"
  | "_xf"
  | "_stageXf"
  | "_morph"
  | "_leaveRoom"
  | "_closeRoom"
  | "_applyVis"
  | "_applyVis0"
  | "_roomExtra"
>;

const methods: Methods & ThisType<HouseView> = {
  _buildRooms(nightFilter) {
    const packs = new Map((this._m.rooms ?? []).map((r) => [r.id, r]));
    this._rooms = this._config.rooms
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
    if (!this._rooms.length) return;
    for (const r of this._rooms) {
      const pk = r.pack;
      if (!pk.day && !pk.night) continue;
      const c = pk.room ? [0, 0, 1, 1] : (r.crop ?? this._polyBox(r.outline));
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
      di.style.opacity = String(this._day ?? 0);
      box.append(ni, di);
      const day = pk.day ?? "";
      const srcs: [HTMLImageElement, string][] = [
        [ni, nonEmpty(pk.night) ?? day],
        [di, day],
      ];
      r.imgs = { box, di, srcs };
      // the room's own light layers join the plan's: the same light, brightness and colour
      for (const rl of pk.lights ?? []) {
        const g = this._glows?.find((x) => x.l.entity === rl.entity);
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
      this._world.appendChild(box);
    }
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "rhit");
    svg.setAttribute("viewBox", "0 0 1 1");
    svg.setAttribute("preserveAspectRatio", "none");
    for (const r of this._rooms) {
      const p = document.createElementNS(SVGNS, "polygon");
      p.setAttribute("points", r.outline.map((q) => q.join(",")).join(" "));
      p.addEventListener("pointerdown", () => void this._roomPrep(r));
      p.addEventListener("click", () => {
        this._roomTap(r);
      });
      svg.appendChild(p);
    }
    this._world.appendChild(svg);
    // so that a room opens, and grows out of the plan, with its picture ready
    setTimeout(() => {
      for (const r of this._rooms ?? []) {
        if (r.imgs && !r.imgs.loaded) {
          for (const [img, src] of r.imgs.srcs) img.src = this._img(src);
          r.imgs.loaded = true;
        }
      }
    }, 4000);
  },

  _polyBox(pts) {
    return model.polyBox(pts);
  },

  _inRoom(pt, poly, tol) {
    return model.inRoom(pt, poly, tol);
  },

  _planToWorld(r, at, z) {
    return model.planToWorld(r.pack, at, z);
  },

  _worldToRoom(r, w) {
    return model.worldToRoom(r.pack, w);
  },

  _onWall(r, w, max) {
    return model.onWall(r.pack, w, max);
  },

  _roomToPlan(r, uv, z) {
    return model.roomToPlan(r.pack, uv, z);
  },

  _placeInRoom(r) {
    const lit = new Map((r.pack.lights ?? []).map((l) => [l.entity, l]));
    for (const { el } of this._els) {
      if (!el.classList.contains("vis") || el._roomItem) continue;
      const it = el._hv;
      const l = it?.type === "light" && it.entity !== undefined ? lit.get(it.entity) : undefined;
      if (l?.inside === false) {
        el.classList.remove("vis"); // its lamps are in the next room
        continue;
      }
      if (el._ra) {
        // already placed, on Simple or All again
        this._at(el, el._ra);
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
        const w = this._planToWorld(r, plan, z);
        const wall = it?.type === "cover" && it.z == null ? this._onWall(r, w) : null;
        // a curtain stands on the floor just inside its wall, so that it reads as hanging in front
        // of the window, not in the wall
        ra = this._worldToRoom(
          r,
          wall
            ? [wall.p[0] + wall.n[0] * 0.2, wall.p[1] + wall.n[1] * 0.2, r.pack.floor_z ?? 0]
            : w,
        );
      }
      el._plan = [el.style.left, el.style.top];
      el._ra = ra;
      this._at(el, ra);
    }
  },

  _spreadRoom() {
    const r = this._roomOpen;
    if (!r) return;
    const wr = this._world.getBoundingClientRect();
    if (!wr.width) return;
    const ms = this._els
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
    for (const m of ms) this._at(m.el, [m.x / wr.width, m.y / wr.height]);
  },

  _areaOf(id) {
    return model.areaOf(this._hass, id);
  },

  _itemKey(it) {
    return model.itemKey(it);
  },

  _itemIds(it) {
    return model.itemIds(it, this._config.ev, this._hass?.states);
  },

  _roomLoad(r) {
    if (r.imgs && !r.imgs.loaded) {
      for (const [img, src] of r.imgs.srcs) {
        img.decoding = "async";
        img.src = this._img(src);
      }
      r.imgs.loaded = true;
    }
  },

  _roomPrep(r) {
    this._roomLoad(r);
    if (!r.imgs) return Promise.resolve();
    const want = r.imgs.srcs
      .map(([img]) => img)
      .filter((img) => !img.classList.contains("layer") || img.classList.contains("lit"));
    return Promise.all(want.map((img) => img.decode().catch(() => undefined)));
  },

  _preloadRooms() {
    const list = (this._rooms ?? []).filter((r) => r.imgs && !r.imgs.loaded);
    let i = 0;
    const next = (): void => {
      const r = list[i++];
      if (!r || !this.isConnected) return;
      this._roomLoad(r);
      setTimeout(next, 700);
    };
    setTimeout(next, 4000);
  },

  // on a phone, in a tab with lamps in the room, a tap opens the room's lamps as big tiles: the
  // lamps on the plan are too small to hit, and the room took the tap
  _roomTap(r) {
    const l = this._compact ? this._roomLamps(r) : [];
    if (l.length) void this._openLights(r);
    else this._openRoomSoon(r);
  },

  // what may leave the house while it is unavailable, such as a plug taken out of the wall: the
  // item says so, or its entity has the label; anything else unavailable stays in sight as a fault
  _gone(it) {
    const id = nonEmpty(it.entity) ?? this._itemIds(it)[0];
    if (!id) return false;
    const s = this._hass?.states[id];
    if (s && s.state !== "unavailable") return false;
    return it.hide_unavailable === true || this._seasonal(id);
  },

  _seasonal(id) {
    const lb = this._config.ui.hide_unavailable_label;
    return !!lb && this._labels(id).includes(lb);
  },

  _labels(id) {
    return model.labels(this._hass, id);
  },

  _roomName(r) {
    return model.roomName(this._hass, r);
  },

  _roomLamps(r) {
    const t = this._config.tabs.find((x) => x.id === this._mode);
    return (t?.items ?? []).filter(
      (it): it is LightItem =>
        it.type === "light" &&
        !!it.entity &&
        !this._gone(it) &&
        this._inRoom((this._compact ? it.compact_at : undefined) ?? it.at, r.outline),
    );
  },

  async _openLights(r) {
    const l = this._roomLamps(r);
    const first = l[0];
    if (!first) return;
    (await this._win()).openWindow(
      this,
      r.id,
      readWindow({
        title: this._roomName(r),
        blocks: [
          {
            type: "lamps",
            room: r.id,
            items: l.map((it) => ({ entity: it.entity, name: this._itemName(it), icon: it.icon })),
          },
        ],
      }),
      nonEmpty(first.entity),
      { key: () => `lights:${r.id}` },
    );
  },

  // waits for the pictures, at most a third of a second, then opens
  _openRoomSoon(r) {
    if (this._opening) return;
    this._opening = true;
    void Promise.race([this._roomPrep(r), new Promise((ok) => setTimeout(ok, 350))]).then(() => {
      this._opening = false;
      this._openRoom(r);
    });
  },

  _openRoom(r, quiet) {
    if (this.controls.panel) {
      this.controls.close(); // a tap beside an open panel only closes it
      return;
    }
    if (this._sheetEl) return;
    const anim = !quiet && this._animOk(r);
    const planPts = anim ? this._planPts(r, this._world.getBoundingClientRect()) : null;
    this._roomAll = false; // every room opens simple
    this._roomOpen = r;
    this._card.classList.add("roomview");
    this._modes.classList.add("inroom");
    this._card.classList.toggle("roomtop", !!r.pack.room);
    if (r.imgs) {
      this._roomLoad(r);
      r.imgs.box.classList.add("on");
    }
    if (r.pack.room) {
      // its own camera straight above the room: the whole picture, every marker where it is in it
      this._view = { width: r.pack.size?.[0] ?? NaN, height: r.pack.size?.[1] ?? NaN };
      this._crop = { min: [0, 0, 1, 1], max: [0, 0, 1, 1] };
    } else {
      // no picture of its own: the plan, zoomed into the room
      const [b0, b1, b2, b3] = this._polyBox(r.outline);
      const mg = 0.01;
      const max = r.crop ?? [
        Math.max(0, b0 - 0.04),
        Math.max(0, b1 - 0.04),
        Math.min(1, b2 + 0.04),
        Math.min(1, b3 + 0.04),
      ];
      const [m0 = NaN, m1 = NaN, m2 = NaN, m3 = NaN] = max;
      this._crop = {
        min: [
          Math.max(b0 - mg, m0),
          Math.max(b1 - mg, m1),
          Math.min(b2 + mg, m2),
          Math.min(b3 + mg, m3),
        ],
        max: [m0, m1, m2, m3],
      };
    }
    this._applyVis();
    if (r.pack.room) this._placeInRoom(r);
    this._buildRoomPanel(r);
    this._layout();
    this._render();
    this._armIdle();
    this._spreadRoom();
    if (planPts) {
      // it grows out of its floor on the plan
      r._planPts = planPts;
      const rp = this._roomPts(r);
      this._morph(this._fit(rp, planPts), null, null, this._clipPolys(this._stage, rp));
      for (const ms of [560, 1200]) {
        setTimeout(() => {
          this._labFlip();
        }, ms);
      }
    }
    this._navSoon();
  },

  _animOk(r) {
    return !!r.pack.room && !!r.pack.floor && !!r.pack.plan && !reducedMotion();
  },

  _roomPts(r) {
    return model.roomPts(r.pack, this._world.getBoundingClientRect());
  },

  _planPts(r, wr) {
    return model.planPts(r.pack, wr);
  },

  // the picture is clipped to the room itself, then to its outline grown far past the edges: CSS
  // animates between polygons of the same points
  _clipPolys(el, pts) {
    const b = el.getBoundingClientRect();
    const loc = pts.map(([x, y]): Point => [x - b.x, y - b.y]);
    return [model.polygon(loc), model.polygon(model.grow(loc))];
  },

  _fit(a, b) {
    return model.fit(a, b);
  },

  _xf(f, s) {
    return model.xf(f, s);
  },

  _stageXf(f) {
    return this._xf(f, this._stage.getBoundingClientRect());
  },

  // one CSS transform on the stage: the browser moves a finished layer, so it costs next to nothing
  // on a tablet
  _morph(from, to, done, clip) {
    const st = this._stage.style;
    clearTimeout(this._morphT);
    st.transformOrigin = "0 0";
    st.willChange = "transform, clip-path";
    st.transition = "none";
    st.transform = from ? this._stageXf(from) : "";
    st.clipPath = clip ? clip[0] : "";
    reflow(this._stage);
    st.transition =
      "transform .5s cubic-bezier(.2, .7, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1)";
    st.transform = to ? this._stageXf(to) : "";
    if (clip) st.clipPath = clip[1];
    this._morphT = setTimeout(() => {
      st.transition = "";
      st.clipPath = "";
      st.willChange = "";
      if (!done) st.transform = "";
      done?.();
      if (done) {
        st.transition = "none";
        st.transform = "";
      }
    }, 520);
  },

  // the plan is put back at once under a copy of the room's picture, and the copy shrinks into the
  // room's floor on the plan and fades as it lands: no wait, and no flash at the end
  _leaveRoom(fromUrl) {
    const r = this._roomOpen;
    if (!r) return;
    if (!this._animOk(r)) {
      this._closeRoom(fromUrl);
      return;
    }
    const from = this._roomPts(r);
    const sr = this._stage.getBoundingClientRect();
    const cr = this._card.getBoundingClientRect();
    const ghost = this._stage.cloneNode(true) as HTMLElement;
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
    this._card.appendChild(ghost);
    this._closeRoom(fromUrl);
    const to = this._planPts(r, this._world.getBoundingClientRect());
    const f = this._fit(from, to);
    const loc = from.map(([x, y]): Point => [x - sr.x, y - sr.y]);
    ghost.style.clipPath = model.polygon(model.grow(loc));
    reflow(ghost);
    ghost.style.clipPath = model.polygon(loc); // it ends as exactly the room, on its tap zone
    ghost.style.transition =
      "transform .5s cubic-bezier(.3, .1, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1), opacity .2s ease-in .32s";
    ghost.style.transform = this._xf(f, sr);
    ghost.style.opacity = "0";
    setTimeout(() => {
      ghost.remove();
    }, 560);
  },

  _closeRoom() {
    const r = this._roomOpen;
    if (!r) return;
    this._roomOpen = null;
    this._card.classList.remove("roomview", "roomtop");
    this._modes.classList.remove("inroom");
    r.imgs?.box.classList.remove("on");
    this._view = null;
    for (const { el } of this._els) {
      if (el._plan) {
        el.style.left = el._plan[0];
        el.style.top = el._plan[1];
        el._plan = null;
        el._ra = null;
        if (el._hvAt) this._at(el, el._hvAt[0], el._hvAt[1]);
      }
    }
    const pn = this._rpanel;
    this._rpanel = null;
    this._roomShown = null;
    this._card.style.padding = "";
    this._rshow?.remove();
    this._rshow = null;
    if (pn && this._animOk(r)) {
      pn.classList.add("out"); // it slides out as the room shrinks back
      setTimeout(() => {
        pn.remove();
      }, 460);
    } else pn?.remove();
    this._setupCrop();
    this._applyVis();
    this._layout();
    this._navSoon();
  },

  _applyVis() {
    this._applyVis0();
    this.covers.syncDoors();
  },

  // the tab's markers; in a room, everything placed on its floor, each thing once (the first tab
  // that has it)
  _applyVis0() {
    const r = this._roomOpen;
    if (!r) {
      for (const { tab, el } of this._els) el.classList.toggle("vis", tab === this._mode);
      return;
    }
    const seen = new Map<string, unknown>();
    const shown = new Set<string>();
    this._roomShown = shown;
    const areas = model.roomAreas(r);
    let extra = false;
    for (const { el } of this._els) {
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
          for (const id of this._itemIds(it)) shown.add(id);
          if (this._roomExtra(it)) extra = true;
        }
        el.classList.toggle("vis", mine && (this._roomAll || !this._roomExtra(it)));
        continue;
      }
      // in the room's HA area (also a curtain drawn just outside the wall on the plan), or on its
      // floor on the plan unless HA puts it in another area, such as a sensor right behind a wall
      const ar = it
        ? this._itemIds(it)
            .map((id) => this._areaOf(id))
            .filter(Boolean)
        : [];
      // room_view puts it in that room only: a sensor above a door, on the plan inside the next room
      const rv = it?.room_view;
      const own = rv && this._rooms?.some((q) => q.id === rv) ? rv === r.id : null;
      let on =
        !!it &&
        !["camera", "waste", "ev"].includes(it.type) &&
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        (own ??
          (ar.some((a) => areas.includes(a)) ||
            (this._inRoom([x / 100, y / 100], r.outline) && (!ar.length || !areas.length))));
      const k = on && it ? this._itemKey(it) : "";
      if (k) {
        if (seen.has(k) && seen.get(k) !== it) on = false;
        else seen.set(k, it);
      }
      if (on && it) {
        for (const id of this._itemIds(it)) shown.add(id);
        if (this._roomExtra(it)) extra = true;
      }
      el.classList.toggle("vis", on && (this._roomAll || !this._roomExtra(it)));
    }
    this._roomHasExtra = extra;
  },

  _roomExtra(it) {
    return model.roomExtra(it, this._config.ui);
  },
};

Object.assign(HouseView.prototype, methods);
