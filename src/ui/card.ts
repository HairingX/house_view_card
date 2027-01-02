/**
 * The house the card shows, `hv-house`: the house itself and its layers, built from one loaded
 * configuration and drawn as Home Assistant's state arrives, and the parts it holds.
 *
 * @packageDocumentation
 */

import { ReactiveElement, html, svg, type ReactiveController } from "lit";
import type { Hass, HassEntity } from "../core/hass.ts";
import {
  or,
  isYaml,
  nonEmpty,
  num,
  point,
  toNum,
  yaml,
  type Point,
  type Yaml,
} from "../core/values.ts";
import type { CardConfig, Item, LightItem } from "../config/card.ts";
import { climateReading, entityLabel, entityOn } from "../model/climate.ts";
import { box, cropBounds, cropWindow, type CropBounds } from "../model/crop.ts";
import { backgroundColor, dayFactor, hexRgb } from "../model/day.ts";
import { declutter, type Spot } from "../model/declutter.ts";
import { musicEntities, resolveMusic } from "../model/music.ts";
import { watched } from "../model/watched.ts";
import { Listener, Pause, SizeWatcher, Ticker } from "./controllers.ts";
import { Cameras } from "./cameras.ts";
import { Controls } from "./controls.ts";
import { Covers } from "./covers.ts";
import { Device } from "./device.ts";
import { Markers } from "./markers.ts";
import { Media } from "./media.ts";
import { Rooms } from "./rooms.ts";
import { Waste } from "./waste.ts";
import { Warnings } from "./warnings.ts";
import { Ev } from "./ev/charger.ts";
import { Icons } from "./icons.ts";
import { MusicLink } from "./music/link.ts";
import { Windows } from "./sheets.ts";
import { Address } from "./nav.ts";
import { answer } from "./press.ts";
import { ScreenFit } from "./fit.ts";
import { add, paint } from "./lit.ts";
import { layerAt } from "./layers.ts";
import { cardStyles } from "./styles.ts";
import { TapLog } from "./tap-log.ts";
import type { LoadedHouse } from "./load.ts";
import type {
  Glow,
  Manifest,
  MarkerEl,
  Own,
  PointerDown,
  SoftGlow,
  TabElement,
  UiPad,
} from "./types.ts";
import { t } from "../core/i18n.ts";

export { CARD_TAG } from "../core/log.ts";

/** The colour of a light that does not give its own. */
const WARM = [1, 0.73, 0.45];

/** The card's background at night and by day, where the house pack gives none. */
const GREY = { night: [17, 20, 26], day: [70, 76, 84] };

/**
 * A picture of the house with live, configurable layers on top. Everything it shows comes from
 * its configuration; it knows nothing about any particular house.
 */
export class HouseView extends ReactiveElement {
  /** Home Assistant, as last given. */
  _hass: Hass | undefined;
  /** The configuration the house is built from. */
  declare _config: CardConfig;
  /** The house pack's manifest. */
  declare _m: Manifest;
  /** Every entity the house shows: a change to any of them draws it again. */
  _ids: string[] = [];
  /** How light the day is, in steps of 0.02, as last drawn. */
  _day: number | undefined;

  /** The stage: the picture of the house and the markers, laid out on the screen. */
  declare _stage: HTMLElement;
  /** The picture of the house and its markers, cropped and scaled inside the stage. */
  declare _world: HTMLElement;
  /** The card's own controls above the house. */
  declare _ui: HTMLElement;
  /** The `ha-card` the house is drawn in. */
  declare _card: HTMLElement;
  /** The tab bar. */
  declare _modes: HTMLElement;
  /** The warnings' list. */
  declare _warn: HTMLElement;
  /** What stands in the tab bar's place, when something does. */
  _nav: HTMLElement | undefined;
  /** Every marker, with the tab it shows on. */
  _els: TabElement[] = [];
  /** The light layers of the house pack, with their pictures. */
  _glows: Glow[] | undefined;
  /** The tabs that show the warnings' pins. */
  _pinTabs = new Set<string>();
  /** The tab shown. */
  _mode: string | undefined;
  /** Whether the card is small, as a phone's: markers move to their compact places. */
  _compact: boolean | undefined;
  /** What of the picture the house shows, around everything placed on it. */
  _crop: CropBounds | undefined;
  /** The crop last applied; cleared, the next layout applies it again. */
  _cropKey: string | undefined;
  /** The size of the picture shown, when it is not the house pack's: a room's. */
  _view: { width: number; height: number } | null = null;
  /** The screen and room the room's picture was last moved down for. */
  _safeKey: string | null | undefined;
  /** How far the room's picture is moved down, clear of the bars. */
  _safeTop = 0;
  /** What makes the card as tall as the screen, once it is asked to. */
  _sf: ScreenFit | undefined;
  /** The page the card was last put on. */
  _page: string | undefined;
  /** The tap on a tab whose trailing click is not to reach what it opened. */
  _ghost: PointerDown | null = null;
  /** Where and when the last finger went down. */
  _pdown: PointerDown | undefined;
  /** What the house moves aside from: an open action panel or the heating history. */
  _uiPad: UiPad | null = null;
  /** The tap log, when the YAML asks for one. */
  _tapLog: TapLog | undefined;

  #base = "";
  #built = false;
  /** The keys in the configuration the card does not know, each as a line to read. */
  #cfgIssues: string[] = [];
  #idsE: unknown;
  #sceneIds: string[] | undefined;
  #sceneT = 0;
  /** A finger is down: Home Assistant's updates wait until it lifts. */
  #down = false;
  #held: Hass | true | null = null;
  #lift: (() => void) | undefined;
  #bg = GREY;
  #dayimg: HTMLImageElement | undefined;
  #softGlows: SoftGlow[] = [];
  #modeBtns: [string, HTMLButtonElement][] = [];
  #userFold: boolean | undefined;
  #kRoom: { key: string; k: number } | undefined;
  #szT: ReturnType<typeof setTimeout> | undefined;
  #idle: ReturnType<typeof setTimeout> | undefined;
  /** What the house does only while it is on the page, as its last build set it up. */
  #live: ReactiveController[] = [];
  #onVp: (() => void) | undefined;
  #pressed: Element | null = null;
  #uiPadOn = false;

  /** The house's icons and pictures. */
  readonly icons = new Icons(this);
  /** The house's markers of lights, entities, climates, washers and motion sensors. */
  readonly markers = new Markers(this);
  /** The card's own windows. */
  readonly windows = new Windows(this);
  /** Where one is in the house, as part of the address. */
  readonly address = new Address(this);
  /** The house's rooms, and the open one's panel. */
  readonly rooms = new Rooms(this);
  /** The house's curtains, windows and garage doors, and its rooms' curtains chips. */
  readonly covers = new Covers(this);
  /** The controls in the card's corners and their panels. */
  readonly controls = new Controls(this);
  /** The house's warnings. */
  readonly warnings = new Warnings(this);
  /** The house's cameras. */
  readonly cameras = new Cameras(this);
  /** The house's bins. */
  readonly waste = new Waste(this);
  /** The window of a room's TV and receiver. */
  readonly media = new Media(this);
  /** The window of a device's values. */
  readonly device = new Device(this);
  /** The house's charger and cars. */
  readonly ev = new Ev(this);
  /** The Music link beside the tab bar. */
  readonly musicLink = new MusicLink(this);

  constructor() {
    super();
    new Listener(this, window, "popstate", () => {
      this.address.onPop();
    });
    new Listener(this, window, "location-changed", () => {
      this.address.onNavigate();
    });
  }

  /** Shows the house a loaded configuration describes, with Home Assistant when it is there. */
  show(pack: LoadedHouse, hass?: Hass): void {
    if (hass) this._hass = hass;
    this.#start(pack);
  }

  /** Home Assistant's state, given anew on every change. */
  set hass(hass: Hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this.#built) return;
    // Nothing is rebuilt under a finger: a tap whose button is replaced is lost.
    if (this.#down) {
      this.#held = this.#held ?? old ?? true;
      return;
    }
    this.#update(old ?? null, hass);
    this.icons.fill();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._sf)
      requestAnimationFrame(() => {
        this._fitHeight();
      });
    this._page = location.pathname;
    if (this.rooms.list) this.address.follow(true);
    if (this.#built) {
      this.#release();
      // A warning's time may have come meanwhile: its timer was stopped.
      this.warnings.redraw();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._sf?.stop();
    this.warnings.stop();
    // A finger still down, as on a hold that opens another view, lifts where the house cannot see.
    this.#down = false;
  }

  /** Draws the updates that waited for a finger to lift. */
  #release(): void {
    this.#down = false;
    const o = this.#held;
    this.#held = null;
    if (o && this._hass) this.#update(o === true ? null : o, this._hass);
  }

  /**
   * Draws what changed: everything when an entity the house shows did, else only what shows any
   * entity.
   */
  #update(old: Hass | null, hass: Hass): void {
    // Home Assistant replaces a state object only when that entity changes.
    if (old && !this.#changed(old, hass)) {
      // what an area or a device is called, and its icon, change without any state
      const named = (["areas", "devices", "entities"] as const).some((k) => old[k] !== hass[k]);
      if (named || old.states !== hass.states) {
        this.warnings.render();
        if (this.rooms.current) this.rooms.panel.render();
        this.windows.redraw();
      }
      return;
    }
    this._render();
  }

  /** Builds and draws the house its configuration and pack describe. */
  #start(pack: LoadedHouse): void {
    this._config = pack.config;
    this._m = pack.manifest;
    this.#base = pack.base;
    this.#cfgIssues = [...pack.issues];
    this.#built = true;
    this._ids = this.#watched();
    this.#build();
    this._render();
    this.address.follow(true);
  }

  /** The entities the house shows, with the players Home Assistant gives the Music link. */
  #watched(given?: Hass): string[] {
    const h = given ?? this._hass;
    const music = this._config.music;
    // The Music link: what plays, and who; players found in Home Assistant too.
    const more = music && h ? musicEntities(resolveMusic(h, music)) : [];
    return watched(this._config, this._m.lights, more);
  }

  /** Whether an entity the house shows, or a scene a room's chip shows, changed. */
  #changed(a: Hass, b: Hass): boolean {
    // Players found in Home Assistant: again when one is added or deleted.
    if (this._config.music && this.#idsE !== b.entities) {
      this.#idsE = b.entities;
      this._ids = this.#watched(b);
      this.warnings.stale();
      return true;
    }
    if (this._ids.some((id) => a.states[id] !== b.states[id])) return true;
    // Room chips show the last scene run.
    if (!this.#sceneIds || Date.now() - this.#sceneT > 60000) {
      this.#sceneT = Date.now();
      this.#sceneIds = this.covers.chips.flatMap((r) => this.covers.scenes(r, b));
    }
    return this.#sceneIds.some((id) => a.states[id] !== b.states[id]);
  }

  /** The address of a picture of the house pack, new with each revision of the pack. */
  _img(name: string): string {
    return `${this.#base}${name}?v=${String(this._m.revision ?? 1)}`;
  }

  /** The angle on the screen of a direction given as east and north. */
  _screenAngle(v: readonly number[]): number {
    const m = this._m;
    const [east = 0, north = 0] = v;
    if (m.north != null) {
      const bearing = (Math.atan2(east, north) * 180) / Math.PI;
      return ((m.north + bearing - 90) * Math.PI) / 180;
    }
    // Neither a projection nor north given: north is up.
    const P = m.projection ?? { ux: 1, uy: 0, vx: 0, vy: -1 };
    return Math.atan2(
      (P.vx * east + P.vy * north) * m.height,
      (P.ux * east + P.uy * north) * m.width,
    );
  }

  /** An entity's state, when Home Assistant has it. */
  _st(id: string | null | undefined): HassEntity | undefined {
    return id ? this._hass?.states[id] : undefined;
  }

  /** An entity's state as a number, or `NaN`. */
  _num(id: string | null | undefined): number {
    const v = toNum(this._st(id)?.state);
    return Number.isFinite(v) ? v : NaN;
  }

  /** An entity's state in Home Assistant's words, or `blank` when it has none. */
  _fmt(id: string | null | undefined, blank = ""): string {
    const s = this._st(id);
    if (!s || ["unknown", "unavailable"].includes(s.state)) return blank;
    if (this._hass?.formatEntityState) return this._hass.formatEntityState(s);
    const u = s.attributes.unit_of_measurement;
    return typeof u === "string" && u ? `${s.state} ${u}` : s.state;
  }

  /** Reads a preference kept in the browser, or keeps one when a value is given. */
  _pref(k: string, v?: string): string | null | undefined {
    // Private windows may refuse storage.
    try {
      if (v === undefined) return localStorage.getItem("house-view-card." + k);
      localStorage.setItem("house-view-card." + k, v);
    } catch {
      // Not kept.
    }
    return v;
  }

  /** Calls a Home Assistant service. */
  _svc(domain: string, service: string, data?: Yaml): void {
    void this._hass?.callService(domain, service, data);
  }

  /** Opens Home Assistant's own dialog of an entity, closing the card's window. */
  _moreInfo(entityId: string | null | undefined): void {
    // Home Assistant's own dialog: no window of the card's is opened from it.
    this.windows.undrill();
    if (entityId)
      this.dispatchEvent(
        new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
      );
  }

  /** Draws the house as Home Assistant's state says: the light, the markers and every part. */
  _render(): void {
    const h = this._hass;
    if (!this._glows || !this.#dayimg || !h) return;
    for (const { el } of this._els)
      if (el._hv) el.classList.toggle("gone", this.rooms.gone(el._hv));
    const day = Math.round(dayFactor(h, this._config.background) * 50) / 50;
    if (day !== this._day) {
      this._day = day;
      this.#dayimg.style.opacity = String(day);
      for (const r of this.rooms.list ?? []) if (r.imgs) r.imgs.di.style.opacity = String(day);
      this._card.style.backgroundColor = backgroundColor(this.#bg.night, this.#bg.day, day);
    }
    const floor = 0.55 + 0.25 * day;
    const boost = (1 + 0.6 * day).toFixed(2);
    const lit = (st: { attributes: Yaml } | undefined): number => {
      const b = st?.attributes.brightness;
      const bri = b != null ? toNum(b) / 255 : 1;
      return floor + (1 - floor) * Math.sqrt(Math.min(1, bri / 0.5));
    };
    const rgbOf = (v: unknown): number[] | null =>
      Array.isArray(v) ? (v as unknown[]).map(toNum) : null;
    for (const { l, parts } of this._glows) {
      const s = h.states[l.entity];
      const on = s?.state === "on";
      const rgb = l.neutral ? rgbOf(s?.attributes.rgb_color) : null;
      const c = rgb ? rgb.map((v) => v / 255) : WARM;
      const mx = (k: number | undefined): string => {
        const x = k ?? NaN;
        return `${String(0.3 * x)} ${String(0.59 * x)} ${String(0.11 * x)} 0 0`;
      };
      for (const { img, fid, cm } of parts) {
        img.style.opacity = on ? String(lit(s) * (l.gain ?? 1)) : "0";
        img.classList.toggle("lit", on);
        const f = (fid ? `url(#${fid}) ` : "") + (day > 0 ? `brightness(${boost})` : "");
        if (img.style.filter !== f) img.style.filter = f;
        if (cm) cm.setAttribute("values", `${mx(c[0])} ${mx(c[1])} ${mx(c[2])} 0 0 0 1 0`);
      }
    }
    for (const { it, g } of this.#softGlows) {
      const s = h.states[it.entity ?? ""];
      const on = s?.state === "on";
      const rgb = rgbOf(s?.attributes.rgb_color) ?? [255, 196, 128];
      g.style.setProperty("--gc", rgb.join(","));
      g.style.opacity = on ? String(lit(s) * toNumOr(it.gain, 0.9)) : "0";
    }
    for (const { it, b, si, layer } of this.markers.lights) {
      const s = h.states[it.entity ?? ""];
      const on = s?.state === "on";
      const rgb = !layer || layer.neutral ? rgbOf(s?.attributes.rgb_color) : null;
      if (si) {
        si.hass = h;
        si.stateObj = s;
      }
      b.classList.toggle("on", on);
      b.classList.toggle("unavailable", !s || s.state === "unavailable");
      // Only when something is wrong.
      if (it.show === "problem")
        b.classList.toggle("quietok", !!s && !["unavailable", "unknown"].includes(s.state));
      const name = nameOf(it.name, s?.attributes.friendly_name, it.entity);
      b.title = name;
      b.setAttribute("aria-label", name);
      b.setAttribute("aria-pressed", String(on));
      b.style.setProperty("--tint", rgb ? `rgb(${rgb.join(",")})` : "#f2b45c");
    }
    for (const { it, b, si, lb } of this.markers.entities) {
      const s = h.states[it.entity ?? ""];
      const on = entityOn(s);
      if (si) {
        si.hass = h;
        si.stateObj = s;
      }
      b.classList.toggle("on", on);
      b.classList.toggle("unavailable", !s || s.state === "unavailable");
      // Only when something is wrong.
      if (it.show === "problem")
        b.classList.toggle("quietok", !!s && !["unavailable", "unknown"].includes(s.state));
      const name = nameOf(it.name, s?.attributes.friendly_name, it.entity);
      b.title = name;
      b.setAttribute("aria-label", name);
      if (s) {
        const v = entityLabel(h, it, s);
        if (lb.textContent !== v) lb.textContent = v;
      }
    }
    this.warnings.render();
    this.musicLink.render();
    if (this.rooms.current) this.rooms.panel.render();
    this.covers.render();
    if (this.#tabHas("motion")) this.markers.drawMotion();
    this.waste.render();
    this.cameras.render();
    for (const v of this.cameras.views) if (v.hass !== undefined) v.hass = h;
    this.markers.drawAppliances();
    this.ev.draw();
    for (const { it, t: tile, v, tg, hu, fo, co } of this.markers.climates) {
      const r = climateReading(h, it);
      v.textContent = r.temperature;
      if (tg) tg.textContent = r.target;
      if (hu) hu.textContent = r.humidity;
      if (fo) fo.textContent = r.floor;
      if (co) {
        co.textContent = r.co2;
        co.parentElement?.classList.toggle("hi", r.co2High);
        co.parentElement?.classList.toggle("vhi", r.co2VeryHigh);
      }
      tile.classList.toggle("heating", r.heating);
      tile.classList.toggle("unavailable", r.unavailable);
      tile.title = r.heating
        ? t("nameHeating", { name: this.markers.name(it) })
        : this.markers.name(it);
    }
  }

  /** Builds the house and its layers: the pictures, light, markers, tab bar and controls. */
  #build(): void {
    const m = this._m;
    const cfg = this._config;
    const bg = cfg.background;
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    this.icons.watch(root);
    const nightImg = m.night ?? m.day;
    const nightFilter = m.night
      ? `brightness(${String(bg.night_brightness)}) saturate(1.1)`
      : "brightness(.38) saturate(.75)";
    paint(
      root,
      html`
      <style></style>
      <ha-card class="${cfg.ui.fit ? "fit" : ""}">
        <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs id="defs"></defs></svg>
        <div class="stage" id="stage"><div class="world" id="world">
          <img id="night" src="${this._img(nightImg)}" alt="">
          <img id="dayimg" class="day" src="${this._img(m.day)}" alt="" style="opacity:0">
        </div></div>
        <div class="ui" id="ui"></div>
      </ha-card>`,
    );
    const style = root.querySelector("style");
    if (style)
      style.textContent = cardStyles(
        nonEmpty(cfg.ui.height) ?? "calc(100dvh - var(--header-height, 56px))",
      );
    const stage = byId(root, "stage", HTMLElement);
    const world = byId(root, "world", HTMLElement);
    const defs = byId(root, "defs", Element);
    this._stage = stage;
    this._world = world;
    this._ui = byId(root, "ui", HTMLElement);
    this.#dayimg = byId(root, "dayimg", HTMLImageElement);
    byId(root, "night", HTMLElement).style.filter = nightFilter;
    const card = root.querySelector<HTMLElement>("ha-card");
    if (!card) throw new Error("house-view-card: ha-card is missing");
    this._card = card;
    this.#bg =
      m.background?.night && m.background.day
        ? { night: hexRgb(m.background.night), day: hexRgb(m.background.day) }
        : GREY;
    this._els = [];
    const own = (tab: string, el: MarkerEl): MarkerEl => {
      el.classList.add("it");
      this._els.push({ tab, el });
      return el;
    };
    // 1. Light: the rendered layers from the manifest, always on, whatever the tab.
    const items = cfg.tabs.flatMap((t) => t.items);
    this._glows = m.lights.map((l, i) => {
      const parts = (typeof l.image === "string" ? [l.image] : l.image).map((image, j) => {
        const img = document.createElement("img");
        img.className = "layer";
        img.src = this._img(layerAt(img, image, [m.width, m.height]));
        img.alt = "";
        img.decoding = "async";
        if (l.neutral)
          add(
            defs,
            svg`<filter id="t${i}_${j}" color-interpolation-filters="sRGB"><feColorMatrix id="cm${i}_${j}" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter>`,
          );
        world.appendChild(img);
        return {
          img,
          fid: l.neutral ? `t${String(i)}_${String(j)}` : null,
          cm: l.neutral ? root.getElementById(`cm${String(i)}_${String(j)}`) : null,
        };
      });
      return { l, parts };
    });
    // A soft glow for lights placed on the plan that have no rendered layer: flat floor plans.
    const rendered = new Set(m.lights.map((l) => l.entity));
    const glowDone = new Set<string>();
    this.#softGlows = items
      .filter((it): it is LightItem => {
        if (it.type !== "light" || it.glow === false) return false;
        const e = it.entity ?? "";
        if (rendered.has(e) || glowDone.has(e)) return false;
        glowDone.add(e);
        return true;
      })
      .map((it) => {
        const g = document.createElement("div");
        g.className = "glow";
        g.style.left = String(it.at[0] * 100) + "%";
        g.style.top = String(it.at[1] * 100) + "%";
        const gs = it.glow_size;
        if ((typeof gs === "number" || typeof gs === "string") && gs)
          g.style.setProperty("--gs", String(gs) + "%");
        world.appendChild(g);
        return { it, g };
      });
    // Under the markers.
    this.rooms.build(nightFilter);
    this.rooms.preload();
    // 2. The tabs' items.
    this.markers.lights = [];
    this.markers.climates = [];
    this.covers.markers = [];
    this.covers.chips = [];
    this.markers.motions = [];
    this.cameras.tiles = [];
    this.markers.entities = [];
    this.waste.chips = [];
    this.markers.appliances = [];
    this.ev.markers = [];
    this._pinTabs = new Set();
    const dim = document.createElement("div");
    dim.className = "camdim";
    stage.appendChild(dim);
    for (const t of cfg.tabs)
      for (const it of t.items) {
        if (it.type === "warning_pins") {
          this._pinTabs.add(t.id);
          continue;
        }
        // indicators: its markers only show, and a tap goes through to the room under them. The
        // bins stay tappable: marking them out is something to do.
        buildItem(
          this,
          it,
          (el) => {
            const mk: MarkerEl = el as typeof el & MarkerEl;
            mk._hv = it;
            if (t.indicators && it.type !== "waste") mk.classList.add("ind");
            return own(t.id, mk) as typeof el & MarkerEl;
          },
          false,
        );
      }
    // A room's own items: only in its picture.
    for (const r of cfg.rooms)
      for (const it of r.items)
        buildItem(
          this,
          it,
          (el) => {
            const mk: MarkerEl = el as typeof el & MarkerEl;
            mk._hv = it;
            mk._roomItem = r.id;
            return own("room:" + r.id, mk) as typeof el & MarkerEl;
          },
          true,
        );
    this.covers.items = items.filter((it) => it.type === "cover");
    for (const t of cfg.tabs)
      for (const it of t.items)
        if (it.type === "cover_room")
          this.covers.buildChip(
            it,
            (el) => own(t.id, el as typeof el & MarkerEl) as typeof el & MarkerEl,
          );
    this._setupCrop();
    // 3. The card's own controls: tabs, warnings, action panels.
    this._warn = document.createElement("div");
    this._warn.className = "warn";
    this.#buildTabs();
    this.musicLink.build();
    this._place(this._warn, cfg.ui.warnings.position);
    this._warn.classList.toggle("left", cfg.ui.warnings.position.endsWith("left"));
    {
      const w = cfg.ui.warnings.width;
      this._warn.style.setProperty("--warn-w", typeof w === "number" ? `${String(w)}px` : w);
    }
    this._ui.append(this._nav ?? this._modes, this._warn);
    this.controls.build();
    for (const c of this.#live) {
      c.hostDisconnected?.();
      this.removeController(c);
    }
    this.#live = [
      new Ticker(this, 30000, () => {
        if (this.#tabHas("motion")) this.markers.drawMotion();
      }),
      // Taking the pictures away ends their streams.
      new Pause(
        this,
        () => {
          this.cameras.stop();
        },
        () => {
          if (this.#tabHas("camera")) this.cameras.start();
        },
      ),
      new Pause(
        this,
        () => {
          clearTimeout(this.#idle);
        },
        () => {
          this._armIdle();
        },
      ),
    ];
    this._card.addEventListener("pointerdown", () => {
      this._armIdle();
    });
    // Press feedback for anything tappable.
    this._card.addEventListener(
      "pointerdown",
      (e) => {
        this._pdown = { x: e.clientX, y: e.clientY, t: Date.now() };
        const el = e
          .composedPath()
          .find(
            (n): n is Element =>
              n instanceof Element && n.matches("button, .croom, .tmp, .cam, .ent"),
          );
        if (el) {
          this.#pressed = el;
          el.classList.add("press");
        }
      },
      true,
    );
    const unpress = (): void => {
      this.#pressed?.classList.remove("press");
      this.#pressed = null;
    };
    for (const ev of ["pointerup", "pointercancel", "pointerleave"])
      this._card.addEventListener(ev, unpress, true);
    // While a finger is down Home Assistant's updates wait; they are drawn once it lifts, after
    // its tap has been handled.
    this._card.addEventListener(
      "pointerdown",
      () => {
        this.#down = true;
      },
      true,
    );
    const lift = (this.#lift ??= () => {
      setTimeout(() => {
        this.#release();
      }, 60);
    });
    // Also when it lifts off the card.
    for (const ev of ["pointerup", "pointercancel"])
      this.#live.push(new Listener(this, window, ev, lift, true));
    this.#live.push(
      new SizeWatcher(this, this._card, () => {
        this._layout();
      }),
    );
    // fit: the card is exactly as tall as what is left of the screen below Home Assistant's
    // header, with tabs, notches and the iPhone's toolbar too, so the page never scrolls.
    const onVp = (this.#onVp ??= () => {
      this._fitHeight();
    });
    this.#live.push(new Listener(this, window, "resize", onVp));
    if (window.visualViewport)
      this.#live.push(new Listener(this, window.visualViewport, "resize", onVp));
    requestAnimationFrame(() => {
      this._fitHeight();
    });
    setTimeout(() => {
      this._fitHeight();
    }, 400);
    // Touch: a tap that opens an overlay must not let the trailing synthetic click hit the
    // overlay, which would close it at once.
    this._card.addEventListener(
      "click",
      (e) => {
        const g = this._ghost;
        if (g && Date.now() - g.t < 450 && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 30) {
          this._ghost = null;
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true,
    );
    // Why a tap did or did not take.
    if (cfg.ui.debug_taps && !this._tapLog) {
      void Promise.resolve().then(() => {
        this._tapLog = new TapLog(this);
      });
    }
    if (cfg.ui.show_position) this._posTool();
    if (this.#cfgIssues.length) this.#cfgNote();
    const first = cfg.tabs[0];
    if (first) this._setMode(first.id);
  }

  /** Adds the note of the options the card does not know, which opens their list. */
  #cfgNote(): void {
    const lines = this.#cfgIssues;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cfgnote";
    b.textContent = `${String(lines.length)} ${lines.length === 1 ? "option" : "options"} not known`;
    b.addEventListener("click", () => {
      const body = this.windows.open("Options not known");
      paint(
        body,
        html`<p>The card leaves these out. Correct them in the YAML, or start a key with x- to keep it.</p><ul class="cfgissues">${lines.map((l) => html`<li>${l}</li>`)}</ul>`,
      );
    });
    this._ui.append(b);
  }

  /** Adds the tool that tells the position of a tap on the house, for the YAML. */
  _posTool(): void {
    const tool = document.createElement("div");
    tool.className = "postool";
    paint(
      tool,
      html`<button type="button" class="ppick" aria-pressed="false">Pick a position</button><input class="pv" readonly placeholder="Tap the house" aria-label="Position"><button type="button" class="pcopy" disabled>Copy</button>`,
    );
    const pin = document.createElement("div");
    pin.className = "pospin";
    pin.hidden = true;
    this._ui.append(tool, pin);
    const pick = tool.querySelector<HTMLButtonElement>(".ppick");
    const pv = tool.querySelector<HTMLInputElement>(".pv");
    const copy = tool.querySelector<HTMLButtonElement>(".pcopy");
    if (!pick || !pv || !copy) return;
    let on = false;
    pick.addEventListener("click", () => {
      on = !on;
      pick.setAttribute("aria-pressed", String(on));
      pick.textContent = on ? "Picking - tap the house" : "Pick a position";
      if (!on) pin.hidden = true;
    });
    copy.addEventListener("click", () => {
      // No clipboard over plain http: selected, to copy by hand.
      navigator.clipboard.writeText(pv.value).then(
        () => {
          answer(this, copy);
        },
        () => {
          pv.focus();
          pv.select();
        },
      );
    });
    const show = (e: PointerEvent | MouseEvent): void => {
      const cr = this._card.getBoundingClientRect();
      const wr = this._world.getBoundingClientRect();
      const u = (e.clientX - wr.left) / wr.width;
      const v = (e.clientY - wr.top) / wr.height;
      const mk = e.composedPath().find((n): n is MarkerEl => !!(n as Partial<MarkerEl>)._hv);
      const r = this.rooms.current;
      let t: string;
      if (mk?._hv) {
        const it = mk._hv;
        const ra = it.room_at ? `, room_at: ${xy(it.room_at)}` : "";
        t = `${or(or(it.entity, it.name), it.type)}: at: ${xy(it.at ?? [])}${ra}`;
      } else if (r?.pack.room) {
        // at: for a marker 1 m up, as markers are placed.
        const at = this.rooms.toPlan(r, [u, v], 1);
        t = `at: ${xy(at)}, room_at: ${xy([u, v])}`;
      } else t = `at: ${xy([u, v])}`;
      pv.value = t;
      copy.disabled = false;
      pin.hidden = false;
      pin.style.left = `${String(e.clientX - cr.left)}px`;
      pin.style.top = `${String(e.clientY - cr.top)}px`;
    };
    for (const ty of ["pointerdown", "pointerup", "click"] as const)
      this._card.addEventListener(
        ty,
        (e) => {
          if (!on || !e.composedPath().includes(this._stage)) return;
          e.stopPropagation();
          e.preventDefault();
          if (ty === "pointerup") show(e);
        },
        true,
      );
  }

  /** Makes the card as tall as the screen leaves it, where the YAML asks for that. */
  _fitHeight(): void {
    if (!this.#built || !this._config.ui.fit || this._config.ui.height) return;
    (this._sf ??= new ScreenFit(this._card, 240)).fit();
  }

  /** Places one of the card's controls at a position such as `top-left`. */
  _place(el: HTMLElement, pos: string): void {
    const [v = "top", h = "center"] = pos.includes("-") ? pos.split("-") : [pos, "center"];
    const st = el.style;
    st.top = st.bottom = st.left = st.right = st.translate = "";
    st.setProperty(v, "12px");
    if (h === "center") {
      st.left = "50%";
      st.translate = "-50% 0";
    } else st.setProperty(h, "12px");
  }

  /** Whether a tab, the shown one by default, has an item of a type. */
  #tabHas(type: Item["type"], tab?: string): boolean {
    const id = tab ?? this._mode;
    return !!this._config.tabs.find((t) => t.id === id)?.items.some((it) => it.type === type);
  }

  /** Builds the tab bar. */
  #buildTabs(): void {
    const u = this._config.ui.tabs;
    const modes = document.createElement("div");
    modes.className = "modes" + (u.display !== "icon" ? " txt" : "");
    this._place(modes, u.position);
    const home = this._config.ui.idle.tab ?? this._config.tabs[0]?.id;
    this.#modeBtns = this._config.tabs.map((t) => {
      const mb = document.createElement("button");
      mb.type = "button";
      mb.setAttribute("aria-label", t.name);
      mb.title = t.name;
      if (u.display !== "text" && t.icon && customElements.get("ha-icon")) {
        const i = document.createElement("ha-icon");
        i.setAttribute("icon", t.icon);
        mb.appendChild(i);
      }
      if (u.display !== "icon" || !t.icon || !customElements.get("ha-icon")) {
        const s = document.createElement("span");
        s.className = "lbl";
        s.textContent = t.name;
        mb.appendChild(s);
      }
      if (t.id === home) mb.classList.add("home");
      mb.addEventListener("pointerup", (e) => {
        e.preventDefault();
        this._ghost = { t: Date.now(), x: e.clientX, y: e.clientY };
        this._pickMode(t.id);
      });
      // The keyboard.
      mb.addEventListener("click", () => {
        this._pickMode(t.id);
      });
      modes.appendChild(mb);
      return [t.id, mb];
    });
    if (this.#modeBtns.length < 2) modes.hidden = true;
    this._modes = modes;
  }

  /** Answers a tap on a tab: shows it, folds the tab bar, or leads back out of a room. */
  _pickMode(k: string): void {
    if (this.rooms.current) {
      // The tab's own button leads back to the plan on it.
      if (k !== this._mode) {
        this.rooms.close();
        this._setMode(k);
      } else this.rooms.leave();
      return;
    }
    if (k === this._mode) {
      this._modes.classList.toggle("collapsed");
      this.#userFold = this._modes.classList.contains("collapsed");
      return;
    }
    this._setMode(k);
    if (this._compact && this._config.ui.tabs.collapse !== "open")
      this._modes.classList.add("collapsed");
  }

  /** Lays the house out on the card at its size: crop, padding and the markers' size. */
  _layout(): void {
    const r = this._card.getBoundingClientRect();
    const u = this._config.ui;
    const compact = r.width < 760 || r.height < 520;
    // A phone held upright: windows take the card's whole height.
    this._card.classList.toggle("narrow", r.width < 600);
    if (compact !== this._compact) {
      this._compact = compact;
      this._card.classList.toggle("compact", compact);
      const fold = u.tabs.collapse === "closed" || (u.tabs.collapse === "auto" && compact);
      this._modes.classList.toggle("collapsed", this.#userFold ?? fold);
      this.warnings.redraw();
      // In a room: placed in the room.
      for (const e of this._world.querySelectorAll<MarkerEl>("*"))
        if (e._hvAt && !e._plan) this._at(e, e._hvAt[0], e._hvAt[1]);
    }
    let cw = r.width;
    let ch = r.height;
    if (this.rooms.current) {
      const side = !compact || r.width > r.height;
      const pw = Math.round(Math.min(380, r.width * 0.36));
      const ph = Math.round(r.height * 0.42);
      // The safe zone: when a marker would sit under the home button or the warnings, the room's
      // picture moves down just enough.
      const sk = `${String(Math.round(r.width))}x${String(Math.round(r.height))}:${this.rooms.current.id}`;
      if (sk !== this._safeKey) {
        this._safeKey = sk;
        this._safeTop = 0;
      }
      const top = this._safeTop || 0;
      ch -= top;
      this._card.classList.toggle("rbottom", !side);
      // The panel is hidden: the whole screen for the picture.
      if (!this.rooms.panel.el) this._card.style.padding = `${String(top)}px 0 0 0`;
      else {
        this._card.style.padding = side
          ? `${String(top)}px ${String(pw)}px 0 0`
          : `${String(top)}px 0 ${String(ph)}px 0`;
        this._card.style.setProperty("--rpw", side ? String(pw) + "px" : "100%");
        this._card.style.setProperty("--rph", side ? "100%" : String(ph) + "px");
        if (side) cw -= pw;
        else ch -= ph;
      }
    } else if (this._uiPad || this.#uiPadOn) {
      // An action panel or the heating history: the house moves aside, so nothing it picks out
      // is under it.
      const p = this._uiPad;
      this.#uiPadOn = !!p;
      this._card.classList.toggle("padded", !!p);
      this._card.style.padding = p ? `0 0 ${String(p.bottom)}px ${String(p.left)}px` : "";
      if (p) {
        cw -= p.left;
        ch -= p.bottom;
      }
    }
    this.#applyCrop(cw, ch);
    this.cameras.fitFull();
    if (this.controls.panel && !this.controls.panel.heat)
      requestAnimationFrame(() => {
        this.controls.pan();
      });
    // Markers follow the size of the house on screen; in a room, a much smaller area shown much
    // larger, they go by its area on screen. Its size without transforms: a room opens with the
    // stage scaled down to its floor on the plan. In a room, one size for as long as it stays
    // open at this screen size: moving the picture down clear of the bars makes it a little
    // smaller, and the markers would change size with it.
    const sr = { width: this._stage.offsetWidth, height: this._stage.offsetHeight };
    const kRoom = (): number =>
      Math.max(compact ? 0.8 : 1.15, Math.min(1.5, Math.sqrt(sr.width * sr.height) / 700));
    const kKey = this.rooms.current ? this._safeKey : null;
    if (kKey && (this.#kRoom?.key !== kKey || !(this._safeTop > 0)))
      this.#kRoom = { key: kKey, k: kRoom() };
    const k =
      this.rooms.current && this.#kRoom
        ? this.#kRoom.k
        : Math.max(0.55, Math.min(1, sr.width / 1350));
    this._stage.style.setProperty("--k", k.toFixed(3));
    // Out of a room: every marker back in its own place.
    if (this.rooms.current)
      requestAnimationFrame(() => {
        this.#safeZone();
      });
    else this.#declutter();
  }

  /** Moves a room's markers apart on a small card where they would cover each other. */
  #declutter(): void {
    const els = [...this._world.querySelectorAll<HTMLElement>(".it.vis")];
    for (const e of els) e.style.translate = "";
    if (!this._compact || !this.rooms.current) return;
    const spots = els
      .map((e) => {
        const b = e.getBoundingClientRect();
        const spot: Spot & { e: HTMLElement } = {
          e,
          x: b.left + b.width / 2,
          y: b.top + b.height / 2,
          w: b.width / 2 + 2,
          h: b.height / 2 + 2,
          dx: 0,
          dy: 0,
          big: e.classList.contains("tmp"),
        };
        return spot;
      })
      .filter((b) => b.w > 3);
    declutter(spots);
    for (const b of spots)
      if (b.dx || b.dy) b.e.style.translate = `${b.dx.toFixed(1)}px ${b.dy.toFixed(1)}px`;
  }

  /** Moves a room's picture down until no marker is under the bars on top. */
  #safeZone(): void {
    if (!this.rooms.current || (this._safeTop || 0) > 240) return;
    // Mid-animation the room is still small on its floor of the plan: measured then, the markers
    // seem clear of the bars.
    if (this._stage.style.transform) {
      clearTimeout(this.#szT);
      this.#szT = setTimeout(() => {
        this.#safeZone();
      }, 120);
      return;
    }
    const zones = [
      this._nav ?? this._modes,
      this._warn,
      this._card.classList.contains("rbottom") ? null : this.rooms.panel.opener,
    ]
      .map((e) => e?.getBoundingClientRect())
      .filter((b): b is DOMRect => !!b && !!b.width && !!b.height);
    const m = 12;
    let need = 0;
    for (const el of this._world.querySelectorAll(".it.vis")) {
      const b = el.getBoundingClientRect();
      if (!b.width) continue;
      for (const z of zones)
        if (
          b.left < z.right + m &&
          b.right > z.left - m &&
          b.top < z.bottom + m &&
          b.bottom > z.top - m
        )
          need = Math.max(need, z.bottom + m - b.top);
    }
    if (need > 0.5) {
      this._safeTop = (this._safeTop || 0) + Math.ceil(need);
      this._layout();
      return;
    }
    this.#declutter();
    this._labFlip();
  }

  /** Turns a room's labels that would be cut off at the top to below their markers. */
  _labFlip(): void {
    // Measured once the room has grown into place: mid-animation the picture is still small, so
    // nothing looks cut off.
    if (!this.rooms.current || this._stage.style.transform) return;
    const st = this._stage.getBoundingClientRect();
    for (const lab of this._world.querySelectorAll(".it.vis .evlab.up, .it.vis .evlab.was-up")) {
      lab.classList.replace("was-up", "up");
      const b = lab.getBoundingClientRect();
      if (b.height && b.top < st.top) lab.classList.replace("up", "was-up");
    }
  }

  /** Works out what of the picture to show, around everything placed on it. */
  _setupCrop(): void {
    const m = this._m;
    const c = this._config.background.crop ?? {};
    const items = this._config.tabs.flatMap((t) => t.items);
    // Spare room on the screen shows more of the picture rather than bars.
    const max = box(c.max) ?? [0, 0, 1, 1];
    const mg = c.margin ?? 0.03;
    // Camera tiles count with their whole box, centred on tile.at, its width in % of the picture.
    const tile = (it: Item): Point[] => {
      if (it.type !== "camera") return [];
      const t = yaml(it.tile);
      const at = point(t.at) ?? it.at;
      if (!at) return [];
      const tw = (num(t.width) ?? 17) / 100;
      const th = (tw * m.width) / (this.cameras.aspect(it) * m.height);
      return [
        [at[0] - tw / 2, at[1] - th / 2],
        [at[0] + tw / 2, at[1] + th / 2],
      ];
    };
    const placed = (it: Item): unknown[] => [
      this._compact && it.compact_at ? it.compact_at : it.at,
      isYaml(it.tile) ? it.tile.at : undefined,
      ...tile(it),
    ];
    const pts = items
      .flatMap(placed)
      .concat(this._config.warnings.rules.map((w) => w.at))
      .map(point)
      .filter((p): p is Point => p !== undefined);
    this._crop = cropBounds(pts, mg, box(c.min), max);
    this.#applyCrop(0, 0);
  }

  /** Crops the picture to the space it has on the card. */
  #applyCrop(cw: number, ch: number): void {
    if (!this._crop) return;
    const size = this._view ?? this._m;
    const W = size.width;
    const H = size.height;
    const adaptive = this._config.ui.fit && this._config.background.crop?.adaptive !== false;
    const { x0, y0, w, h } = cropWindow(this._crop, W, H, cw, ch, adaptive);
    const key = [x0, y0, w, h].map((v) => v.toFixed(4)).join();
    if (key === this._cropKey) return;
    this._cropKey = key;
    this._stage.style.setProperty("--aw", String(Math.round(W * w)));
    this._stage.style.setProperty("--ah", String(Math.round(H * h)));
    const st = this._world.style;
    st.left = String((-x0 / w) * 100) + "%";
    st.top = String((-y0 / h) * 100) + "%";
    st.width = String(100 / w) + "%";
    st.height = String(100 / h) + "%";
  }

  /** Shows a tab. */
  _setMode(k: string): void {
    const prev = this._mode;
    this._mode = k;
    if (k !== prev) {
      if (this.#tabHas("camera", k)) this.cameras.start();
      else if (prev && this.#tabHas("camera", prev)) this.cameras.stop();
    }
    this._card.dataset.mode = k;
    this._stage.dataset.tab = k;
    if (this.rooms.current) this.rooms.close();
    else this.rooms.showMarkers();
    for (const [n, mb] of this.#modeBtns) mb.setAttribute("aria-pressed", String(n === k));
    for (const p of this.warnings.pins) p.classList.toggle("vis", this._pinTabs.has(k));
    this.controls.close();
    this.controls.place();
    this.windows.close();
    if (this.#tabHas("motion", k)) this.markers.drawMotion();
    this._armIdle();
  }

  /** Goes back to the home tab once the house is left alone for the time the YAML gives. */
  _armIdle(): void {
    clearTimeout(this.#idle);
    const u = this._config.ui.idle;
    const home = u.tab ?? this._config.tabs[0]?.id;
    const sec = this.cameras.full ? u.camera_seconds : u.seconds;
    if (home !== undefined && sec > 0 && (this._mode !== home || this.rooms.current))
      this.#idle = setTimeout(() => {
        this._setMode(home);
      }, sec * 1000);
  }

  /** Places a marker at its place on the picture, or at its compact place on a small card. */
  _at(el: MarkerEl, at: Point, compact?: Point): void {
    if (compact) el._hvAt = [at, compact];
    const p = this._compact && compact ? compact : at;
    el.style.left = String(p[0] * 100) + "%";
    el.style.top = String(p[1] * 100) + "%";
  }
}

/**
 * Builds an item's marker with the member its type names; other types have none. A room's own
 * items show only in its picture, so a room has no cameras and no bins.
 */
function buildItem(card: HouseView, it: Item, own: Own, room: boolean): void {
  switch (it.type) {
    case "light":
      card.markers.buildLight(it, own);
      break;
    case "climate":
      card.markers.buildClimate(it, own);
      break;
    case "cover":
      card.covers.build(it, own);
      break;
    case "motion":
      card.markers.buildMotion(it, own);
      break;
    case "camera":
      if (!room) card.cameras.build(it, own);
      break;
    case "entity":
      card.markers.buildEntity(it, own);
      break;
    case "waste":
      if (!room) card.waste.build(it, own);
      break;
    case "appliance":
      card.markers.buildAppliance(it, own);
      break;
    case "ev":
      card.ev.build(it, own);
      break;
    default:
      break;
  }
}

/** An element of the card's own markup, which is always there. */
function byId<T extends Element>(root: ShadowRoot, id: string, kind: abstract new () => T): T {
  const el = root.getElementById(id);
  if (!(el instanceof kind)) throw new Error(`house-view-card: #${id} is missing`);
  return el;
}

/** Where a tap or a marker is, rounded for the YAML. */
function xy(a: readonly number[]): string {
  const f = (v: number | undefined): number => Math.round((v ?? NaN) * 1000) / 1000;
  return `[${String(f(a[0]))}, ${String(f(a[1]))}]`;
}

/** A number from the YAML, or the default when it gives none. */
function toNumOr(v: unknown, d: number): number {
  return typeof v === "number" ? v : d;
}

/** The name a marker is shown by: the YAML's, Home Assistant's, or the entity id. */
function nameOf(name: unknown, friendly: unknown, entity: string | undefined): string {
  if (typeof name === "string" && name) return name;
  if (typeof friendly === "string" && friendly) return friendly;
  return entity ?? "";
}
