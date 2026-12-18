/**
 * The cameras: a live tile on the house while a tab with cameras is open, a tap shows the picture
 * large, a hold opens the entity.
 *
 * @packageDocumentation
 */

import { html, nothing, svg } from "lit";
import type { Hass } from "../core/hass.ts";
import { attrStr } from "../core/hass.ts";
import { nonEmpty, point, str, yaml, type Yaml } from "../core/values.ts";
import { fixedAspect } from "../model/cameras.ts";
import { HouseViewCard } from "./card.ts";
import { paint } from "./lit.ts";
import { SVGNS } from "./glyphs.ts";

/** Home Assistant's helpers for making its own cards. */
interface CardHelpers {
  createCardElement(config: Yaml): HTMLElement & { hass?: Hass };
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

const OFF = html`<svg viewBox="0 0 24 24" width="28" height="28"><path fill="currentColor" d="M3.27 2 2 3.27 4.73 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.82L21 17.18z"/></svg>`;

/** The element, or undefined while the card is not built yet. */
function built<E extends Element>(el: E): E | undefined {
  return el;
}

function fresh(p: string): string {
  return `${p}${p.includes("?") ? "&" : "?"}t=${String(Date.now())}`;
}

const methods: Pick<
  HouseViewCard,
  | "_buildCam"
  | "_camView"
  | "_fixedAspect"
  | "_camAspect"
  | "_camRatio"
  | "_learnAspects"
  | "_camDown"
  | "_startCams"
  | "_renderCams"
  | "_stopCams"
  | "_camMax"
  | "_fitCamFull"
  | "_camClose"
> &
  ThisType<HouseViewCard> = {
  _buildCam(c, own) {
    const tile = yaml(c.tile);
    const tileOwn = point(tile.at);
    const tileAt = tileOwn ?? c.at;
    const dotAt = tileOwn ? c.at : undefined;
    if (!tileAt) return;
    if (dotAt) {
      const lines = own(document.createElementNS(SVGNS, "svg"));
      lines.setAttribute("class", "camlines it");
      lines.setAttribute("viewBox", "0 0 1 1");
      lines.setAttribute("preserveAspectRatio", "none");
      paint(
        lines,
        svg`<line x1="${dotAt[0]}" y1="${dotAt[1]}" x2="${tileAt[0]}" y2="${tileAt[1]}" stroke="#ffffffcc" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`,
      );
      const dot = own(document.createElement("div"));
      dot.className += " camdot";
      this._at(dot, dotAt);
      this._world.append(lines, dot);
    }
    const t = own(document.createElement("div"));
    t.className += " cam";
    // the line to its dot is drawn where the plan has them, so a tile with a dot keeps its place
    this._at(t, tileAt, tileOwn ? undefined : c.compact_at);
    const tw = tile.width;
    if ((typeof tw === "number" || typeof tw === "string") && tw) t.style.width = `${String(tw)}%`;
    t.style.aspectRatio = String(this._camAspect(c));
    paint(
      t,
      html`<div class="v"></div><div class="off">${OFF}Unavailable</div>${c.show_name === false ? nothing : html`<span class="n">${nonEmpty(c.name) ?? c.entity}</span>`}`,
    );
    this._hold(
      t,
      () => {
        if (!this._camDown(c.entity)) this._camMax(c);
      },
      () => {
        this._moreInfo(c.entity);
      },
    );
    this._world.appendChild(t);
    this._camTiles.push({ c, t });
  },

  async _camView(id, host, ratio) {
    host.textContent = "";
    const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
    if (helpers) {
      // Home Assistant's own picture card picks WebRTC, HLS or MJPEG by itself.
      const el = helpers.createCardElement({
        type: "picture-entity",
        entity: id,
        camera_view: "live",
        ...(ratio ? { aspect_ratio: `${String(Math.round(ratio * 1000))}:1000` } : {}),
        show_name: false,
        show_state: false,
        tap_action: { action: "none" },
        hold_action: { action: "none" },
      });
      if (this._hass) el.hass = this._hass;
      host.appendChild(el);
      this._camViews.push(el);
      return;
    }
    // Outside Home Assistant: a snapshot, fetched again and again.
    const img = document.createElement("img");
    host.appendChild(img);
    const tick = (): void => {
      const p = attrStr(this._hass?.states[id], "entity_picture");
      if (p) img.src = fresh(p);
    };
    tick();
    this._camTimers.push(setInterval(tick, 2000));
  },

  _fixedAspect(v) {
    return fixedAspect(v);
  },

  _camAspect(c) {
    return this._fixedAspect(yaml(c.tile).aspect) ?? this._camR?.get(c.entity) ?? 16 / 9;
  },

  _camRatio(id) {
    const known = (this._camR ??= new Map<string, number>());
    const asked = (this._camRq ??= new Map<string, Promise<number | null>>());
    const failed = (this._camFail ??= new Map<string, number>());
    const pending = asked.get(id);
    if (pending) return pending;
    const r0 = known.get(id);
    if (r0) return Promise.resolve(r0);
    // A snapshot that failed is not asked for again for ten minutes.
    if (Date.now() - (failed.get(id) ?? 0) < 600000) return Promise.resolve(null);
    const p = attrStr(this._hass?.states[id], "entity_picture");
    if (!p) return Promise.resolve(null);
    const q = new Promise<number | null>((res) => {
      const im = new Image();
      im.onload = () => {
        const r = im.naturalWidth / im.naturalHeight;
        if (r > 0) known.set(id, r);
        res(known.get(id) ?? null);
      };
      im.onerror = () => {
        asked.delete(id);
        failed.set(id, Date.now());
        res(null);
      };
      im.src = fresh(p);
    });
    asked.set(id, q);
    return q;
  },

  // Only while its tab is open: a snapshot can make a camera start its stream.
  _learnAspects() {
    for (const { c, t } of this._camTiles) {
      if (c.tab !== this._mode || this._roomOpen) continue;
      if (
        this._fixedAspect(yaml(c.tile).aspect) ||
        this._camR?.get(c.entity) ||
        this._camRq?.get(c.entity) ||
        this._camDown(c.entity)
      )
        continue;
      void this._camRatio(c.entity).then((r) => {
        if (!r) return;
        t.style.aspectRatio = String(r);
        this._setupCrop();
        this._cropKey = undefined;
        if (built(this._card)) this._layout();
        // A picture already playing started in the format guessed before.
        const v = t.querySelector<HTMLElement>(".v");
        if (c.tab === this._mode && t.dataset.down === "false" && v)
          void this._camView(c.entity, v, r);
      });
    }
  },

  _camDown(id) {
    const st = this._hass?.states[id];
    return !st || st.state === "unavailable" || st.state === "unknown";
  },

  _startCams() {
    this._stopCams();
    for (const { c, t } of this._camTiles)
      if (c.tab === this._mode) {
        t.dataset.down = String(this._camDown(c.entity));
        const v = t.querySelector<HTMLElement>(".v");
        if (t.dataset.down === "false" && v) void this._camView(c.entity, v, this._camAspect(c));
      }
  },

  _renderCams() {
    this._learnAspects();
    for (const { c, t } of this._camTiles) {
      const down = this._camDown(c.entity);
      t.classList.toggle("unavailable", down);
      if (c.tab === this._mode && String(down) !== t.dataset.down) {
        t.dataset.down = String(down);
        const v = t.querySelector<HTMLElement>(".v");
        if (!v) continue;
        if (down) v.textContent = "";
        else void this._camView(c.entity, v, this._camAspect(c));
      }
    }
  },

  // Taking the pictures away ends their streams.
  _stopCams() {
    for (const iv of this._camTimers) clearInterval(iv);
    this._camTimers = [];
    this._camViews = [];
    for (const { t } of this._camTiles) {
      const v = t.querySelector(".v");
      if (v) v.textContent = "";
    }
    this._camClose();
  },

  _camMax(c) {
    this._camClose();
    const f = document.createElement("div");
    f.className = "camfull";
    const v = document.createElement("div");
    v.className = "v";
    paint(
      f,
      html`${v}<span class="n">${nonEmpty(c.name) ?? c.entity}</span><button class="x" type="button" aria-label="Close">×</button>`,
    );
    f.addEventListener("click", () => {
      this._camClose();
    });
    const fullId = str(c.full);
    const full = fullId && this._hass?.states[fullId] ? fullId : c.entity;
    const aspect = this._fixedAspect(yaml(c.tile).aspect);
    const r =
      full === c.entity
        ? this._camAspect(c)
        : (aspect ?? this._camR?.get(full) ?? this._camAspect(c));
    void this._camView(full, v, r);
    this._ui.appendChild(f);
    this._camFull = f;
    this._camFullR = r;
    this._fitCamFull();
    if (full !== c.entity && !this._camR?.get(full))
      void this._camRatio(full).then((x) => {
        if (x && this._camFull === f && !this._fixedAspect(yaml(c.tile).aspect)) {
          this._camFullR = x;
          this._fitCamFull();
        }
      });
    this._stage.classList.add("camopen");
    built(this._card)?.classList.add("dim-cam");
    this._armIdle();
  },

  // The whole picture, as large as the card allows.
  _fitCamFull() {
    const f = this._camFull;
    const r = this._camFullR;
    if (!f || !r) return;
    const b = this._ui.getBoundingClientRect();
    const w = Math.min(b.width * 0.94, b.height * 0.92 * r);
    const h = w / r;
    Object.assign(f.style, {
      inset: "auto",
      left: `${String((b.width - w) / 2)}px`,
      top: `${String((b.height - h) / 2)}px`,
      width: `${String(w)}px`,
      height: `${String(h)}px`,
    });
  },

  _camClose() {
    built(this._stage)?.classList.remove("camopen");
    built(this._card)?.classList.remove("dim-cam");
    if (this._camFull) {
      this._camFull.remove();
      this._camFull = null;
      this._armIdle();
    }
  },
};

Object.assign(HouseViewCard.prototype, methods);
