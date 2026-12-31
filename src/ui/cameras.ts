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
import type { HouseView } from "./card.ts";
import { press } from "./press.ts";
import type { CameraItem } from "../config/card.ts";
import type { CamTile, Own } from "./types.ts";
import { paint } from "./lit.ts";
import { SVGNS } from "./glyphs.ts";
import { t } from "../core/i18n.ts";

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

/**
 * The house's cameras: their tiles, the pictures playing in them while their tab is open, and the
 * one shown large.
 */
export class Cameras {
  readonly #house: HouseView;
  /** Every camera's tile, as built. */
  tiles: CamTile[] = [];
  /** Home Assistant's picture cards playing, given its state as it changes. */
  views: (HTMLElement & { hass?: Hass })[] = [];
  #timers: ReturnType<typeof setInterval>[] = [];
  /** Each camera's format, width over height, once a snapshot told it. */
  readonly #known = new Map<string, number>();
  readonly #asked = new Map<string, Promise<number | null>>();
  readonly #failed = new Map<string, number>();
  /** The picture shown large, if any. */
  full: HTMLElement | null = null;
  #fullR: number | undefined;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Builds a camera's tile, and the line to its dot when the tile has a place of its own. */
  build(c: CameraItem, own: Own): void {
    const h = this.#house;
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
      h._at(dot, dotAt);
      h._world.append(lines, dot);
    }
    const tileEl = own(document.createElement("div"));
    tileEl.className += " cam";
    // the line to its dot is drawn where the plan has them, so a tile with a dot keeps its place
    h._at(tileEl, tileAt, tileOwn ? undefined : c.compact_at);
    const tw = tile.width;
    if ((typeof tw === "number" || typeof tw === "string") && tw)
      tileEl.style.width = `${String(tw)}%`;
    tileEl.style.aspectRatio = String(this.aspect(c));
    paint(
      tileEl,
      html`<div class="v"></div><div class="off">${OFF}${t("unavailable")}</div>${c.show_name === false ? nothing : html`<span class="n">${nonEmpty(c.name) ?? c.entity}</span>`}`,
    );
    press(
      h,
      tileEl,
      () => {
        if (!this.down(c.entity)) this.max(c);
      },
      () => {
        h._moreInfo(c.entity);
      },
    );
    h._world.appendChild(tileEl);
    this.tiles.push({ c, t: tileEl });
  }

  /** Plays a camera's picture in an element: Home Assistant's own card, else snapshots. */
  async view(id: string, host: HTMLElement, ratio?: number | null): Promise<void> {
    const hass = (): Hass | undefined => this.#house._hass;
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
      const h = hass();
      if (h) el.hass = h;
      host.appendChild(el);
      this.views.push(el);
      return;
    }
    // Outside Home Assistant: a snapshot, fetched again and again.
    const img = document.createElement("img");
    host.appendChild(img);
    const tick = (): void => {
      const p = attrStr(hass()?.states[id], "entity_picture");
      if (p) img.src = fresh(p);
    };
    tick();
    this.#timers.push(setInterval(tick, 2000));
  }

  /** A camera's format: the YAML's, else what a snapshot told, else 16:9. */
  aspect(c: CameraItem): number {
    return fixedAspect(yaml(c.tile).aspect) ?? this.#known.get(c.entity) ?? 16 / 9;
  }

  /** Learns a camera's format from a snapshot; null when there is none to learn it from. */
  ratio(id: string): Promise<number | null> {
    const known = this.#known;
    const asked = this.#asked;
    const failed = this.#failed;
    const pending = asked.get(id);
    if (pending) return pending;
    // A snapshot that failed is not asked for again for ten minutes.
    if (Date.now() - (failed.get(id) ?? 0) < 600000) return Promise.resolve(null);
    const p = attrStr(this.#house._hass?.states[id], "entity_picture");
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
  }

  /** Learns the formats of the open tab's cameras; only then, as a snapshot can start a stream. */
  learnAspects(): void {
    const h = this.#house;
    for (const { c, t } of this.tiles) {
      if (c.tab !== h._mode || h.rooms.current) continue;
      if (
        fixedAspect(yaml(c.tile).aspect) ||
        this.#known.get(c.entity) ||
        this.#asked.get(c.entity) ||
        this.down(c.entity)
      )
        continue;
      void this.ratio(c.entity).then((r) => {
        if (!r) return;
        t.style.aspectRatio = String(r);
        h._setupCrop();
        h._cropKey = undefined;
        if (built(h._card)) h._layout();
        // A picture already playing started in the format guessed before.
        const v = t.querySelector<HTMLElement>(".v");
        if (c.tab === h._mode && t.dataset.down === "false" && v) void this.view(c.entity, v, r);
      });
    }
  }

  /** Whether a camera is down: gone, unavailable or unknown. */
  down(id: string): boolean {
    const st = this.#house._hass?.states[id];
    return !st || st.state === "unavailable" || st.state === "unknown";
  }

  /** Plays the open tab's cameras. */
  start(): void {
    this.stop();
    for (const { c, t } of this.tiles)
      if (c.tab === this.#house._mode) {
        t.dataset.down = String(this.down(c.entity));
        const v = t.querySelector<HTMLElement>(".v");
        if (t.dataset.down === "false" && v) void this.view(c.entity, v, this.aspect(c));
      }
  }

  /** Follows Home Assistant: a camera that goes down stops, one that comes back plays. */
  render(): void {
    this.learnAspects();
    for (const { c, t } of this.tiles) {
      const down = this.down(c.entity);
      t.classList.toggle("unavailable", down);
      if (c.tab === this.#house._mode && String(down) !== t.dataset.down) {
        t.dataset.down = String(down);
        const v = t.querySelector<HTMLElement>(".v");
        if (!v) continue;
        if (down) v.textContent = "";
        else void this.view(c.entity, v, this.aspect(c));
      }
    }
  }

  /** Stops every picture; taking them away ends their streams. */
  stop(): void {
    for (const iv of this.#timers) clearInterval(iv);
    this.#timers = [];
    this.views = [];
    for (const { t } of this.tiles) {
      const v = t.querySelector(".v");
      if (v) v.textContent = "";
    }
    this.close();
  }

  /** Shows a camera large: its `full:` camera when there is one, else itself. */
  max(c: CameraItem): void {
    const h = this.#house;
    this.close();
    const f = document.createElement("div");
    f.className = "camfull";
    const v = document.createElement("div");
    v.className = "v";
    paint(
      f,
      html`${v}<span class="n">${nonEmpty(c.name) ?? c.entity}</span><button class="x" type="button" aria-label="${t("close")}">×</button>`,
    );
    f.addEventListener("click", () => {
      this.close();
    });
    const fullId = str(c.full);
    const full = fullId && h._hass?.states[fullId] ? fullId : c.entity;
    const aspect = fixedAspect(yaml(c.tile).aspect);
    const r =
      full === c.entity ? this.aspect(c) : (aspect ?? this.#known.get(full) ?? this.aspect(c));
    void this.view(full, v, r);
    h._ui.appendChild(f);
    this.full = f;
    this.#fullR = r;
    this.fitFull();
    if (full !== c.entity && !this.#known.get(full))
      void this.ratio(full).then((x) => {
        if (x && this.full === f && !aspect) {
          this.#fullR = x;
          this.fitFull();
        }
      });
    h._stage.classList.add("camopen");
    built(h._card)?.classList.add("dim-cam");
    h._armIdle();
  }

  /** The format of the picture shown large, width over height, as it is shown. */
  get fullFormat(): number | undefined {
    return this.#fullR;
  }

  /** Sizes the picture shown large: the whole picture, as large as the card allows. */
  fitFull(): void {
    const f = this.full;
    const r = this.#fullR;
    if (!f || !r) return;
    const b = this.#house._ui.getBoundingClientRect();
    const w = Math.min(b.width * 0.94, b.height * 0.92 * r);
    const hh = w / r;
    Object.assign(f.style, {
      inset: "auto",
      left: `${String((b.width - w) / 2)}px`,
      top: `${String((b.height - hh) / 2)}px`,
      width: `${String(w)}px`,
      height: `${String(hh)}px`,
    });
  }

  /** Closes the picture shown large. */
  close(): void {
    const h = this.#house;
    built(h._stage)?.classList.remove("camopen");
    built(h._card)?.classList.remove("dim-cam");
    if (this.full) {
      this.full.remove();
      this.full = null;
      h._armIdle();
    }
  }
}
