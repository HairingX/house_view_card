/**
 * The Music page: its own Home Assistant sub-view with this card on it (`page: music`).
 *
 * Three places, each with one job, and nothing moves by itself: Rooms (left; the main screen on a
 * phone) lists every room in the order of the configuration, with what plays or is ready there;
 * Music (right; its own screen on a phone) chooses where to play and what; the bar along the
 * bottom is the chosen room's music, and opens Now playing over the Music. The chosen room is the
 * room the page works with: the bar shows it and Music plays there.
 *
 * The page holds the state and draws its parts; each part, and what a tap on it does, is a module
 * of its own beside it.
 *
 * @packageDocumentation
 */

import { html, render } from "lit";
import type { Hass, HassLocale } from "../../core/hass.ts";
import type { IdleUi } from "../../config/card.ts";
import type { MusicConfig } from "../../config/music.ts";
import {
  musicEntities,
  musicModel,
  musicPath,
  resolveMusic,
  type MusicMemory,
  type MusicModel,
} from "../../model/music.ts";
import {
  maWho,
  type CtxEntry,
  type Plan,
  type Started,
  type StereoTry,
} from "../../model/music-play.ts";
import type { SpCache } from "../../model/music-spotify.ts";
import { CARD_TAG } from "../../core/log.ts";
import { ScreenFit, keepPlace } from "../fit.ts";
import { act } from "./actions.ts";
import { mark, settle, type Busy } from "./busy.ts";
import { drawn } from "./dialogs.ts";
import { icon as ic } from "./icons.ts";
import { barHtml, positions, sheetHtml } from "./now.ts";
import { playHtml, type FavCache } from "./play.ts";
import type { Queue } from "./queue.ts";
import { listHtml, pick } from "./rooms.ts";
import { range } from "./speakers.ts";
import { ctxCheck } from "./start.ts";
import { storedCtx } from "./store.ts";
import { MUSIC_STYLE } from "./styles.ts";
import { t } from "../../core/i18n.ts";

/** What the model keeps between two looks, kept by the card. */
export type { MusicMemory };

/** What the page is opened with. */
export interface MusicPageOptions {
  readonly music: MusicConfig;
  readonly idle: IdleUi;
}

/** The Music page, drawn in the card's shadow root. */
export class MusicPage {
  /** The card the page is drawn in. */
  card: HTMLElement;
  /** `music:` as the configuration gives it. */
  cfg: MusicConfig;
  /** `music:` with the players Home Assistant has. */
  m: MusicConfig;
  /** Seconds without a touch before the page goes back to the house. */
  idleSec: number;
  /** The entities `music:` names. */
  base: string[];
  /** The entities whose change redraws the page: those named, and every group's coordinator. */
  ids: string[];
  /** What the model keeps between two looks. */
  mem: MusicMemory = {};
  /** The chosen room: a group's or speaker's id, or `stereo`. */
  sel: string | null = null;
  /** When a room was last chosen. */
  selAt = 0;
  /** The chosen group's rooms, to follow it when its coordinator changes. */
  selRooms: readonly string[] | null | undefined;
  /** What the sheet over the Music shows on a tablet: `now`, `queue`, or nothing. */
  sheet: string | null = null;
  /** What the screen over the page shows on a phone: `now`, `queue`, or nothing. */
  layer: string | null = null;
  /** Whether Play music is open on a phone. */
  mopen = false;
  /** What Play music is set to. */
  pl: Plan | null = null;
  /** The volume being dragged. */
  drag: string | null = null;
  /** When a volume was last sent. */
  vt = 0;
  /** The queue shown. */
  q: Queue | null = null;
  /** The Sonos favorites' pictures, and which are radio. */
  fav: FavCache = { img: {}, radio: {}, at: 0 };
  /** The Spotify folders read, by account and folder. */
  spc: Record<string, SpCache> = {};
  /** The stereo on its way. */
  stTry: StereoTry | null = null;
  /** Whether the page is shown. */
  on = true;
  /** What was started here, by room. */
  ctx: Record<string, CtxEntry>;
  /** The page's element. */
  el: HTMLElement;
  /** What plays where, as last drawn. */
  md: MusicModel | undefined;
  /** The commands on their way, by the control that sent each. */
  busy: Map<string, Busy> | undefined;
  /** The last music started here. */
  started: Started | undefined;
  /** Whether the page is laid out for a phone. */
  compact: boolean | undefined;
  /** Whether the next drawing starts the lists from the top. */
  fresh = false;
  /** What gets the keyboard after the next drawing. */
  focusTo: string | null = null;
  /** When a finger went down on the page, or 0. */
  down = 0;
  /** The song whose position is being dragged. */
  seeking: string | null = null;
  /** Whether a drawing waits for the finger to lift. */
  pending = false;
  /** The volume last sent, by control, while it is dragged. */
  sent: Record<string, number> | undefined;
  /** When the page was last drawn by its clock. */
  lastFull = 0;
  /** Home Assistant's language and clock. */
  locale: HassLocale | null = null;
  /** What fits the page to the screen. */
  sf: ScreenFit | undefined;
  /** What sees the page change size. */
  ro: ResizeObserver;
  /** The page's clock. */
  tick: ReturnType<typeof setInterval> | undefined;
  /** The way back to the house when no one touches the page. */
  idle: ReturnType<typeof setTimeout> | undefined;
  /** The redrawing when "Checking" ends. */
  chkT: ReturnType<typeof setTimeout> | undefined;
  /** The snackbar's end. */
  snT: ReturnType<typeof setTimeout> | undefined;
  /** Home Assistant, as given last. */
  _h: Hass | undefined;
  /** What a finger that lifts, on the page or off it, does. */
  readonly #up: () => void;
  readonly _onVp: () => void;
  readonly #root: ShadowRoot;

  constructor(card: HTMLElement, cfg: MusicPageOptions) {
    this.card = card;
    this.cfg = cfg.music;
    this.m = cfg.music;
    this.idleSec = cfg.idle.seconds;
    this.base = musicEntities(this.m);
    this.ids = this.base;
    this.ctx = storedCtx();
    const root = card.shadowRoot ?? card.attachShadow({ mode: "open" });
    this.#root = root;
    const style = document.createElement("style");
    style.textContent = MUSIC_STYLE;
    const mu = document.createElement("ha-card");
    mu.className = "mu";
    mu.append(
      ...drawn(html`
        <div class="top">
          <button type="button" class="home" data-act="home" aria-label="${t("backToHouse")}" title="${t("backToHouse")}">${ic("home", 28)}</button>
          <span class="sp"></span>
          <button type="button" class="btn" data-act="stop-all">${ic("stop")}${t("stopAllMusic")}</button>
        </div>
        <div class="cols"><div class="list scroll" id="list"></div><section class="pane" id="pane" aria-label="${t("music")}"><div class="mus" id="music"></div><div class="sheet" id="sheet" role="region" aria-label="${t("nowPlaying")}" hidden></div></section></div>
        <div class="np" id="np" role="region" aria-label="${t("nowPlaying")}"></div>
        <div class="bar"><button type="button" class="btn light" data-act="play-new">${ic("play")}${t("playMusic")}</button><button type="button" class="btn" data-act="stop-all">${ic("stop")}${t("stopAllMusic")}</button></div>
        <div class="layer mlayer" id="mlayer" hidden></div>
        <div class="layer nlayer" id="layer" hidden></div>
        <div class="snack" id="snack" role="status" hidden><span></span><button type="button"></button></div>
        <div class="banner" id="banner" role="status" hidden><span class="spin"></span><span>${t("reconnecting")}</span></div>
        <div class="scrim" id="scrim" hidden></div>
`).childNodes,
    );
    root.replaceChildren(style, mu);
    this.el = mu;
    this.el.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest("[data-act]") : null;
      if (!(b instanceof HTMLElement) || !this.el.contains(b)) return;
      if (
        (b instanceof HTMLButtonElement && b.disabled) ||
        b.getAttribute("aria-disabled") === "true"
      )
        return;
      act(this, String(b.dataset.act), b.dataset);
    });
    this.el.addEventListener("keydown", (e) => {
      const sc = this.$("#scrim");
      if (e.key === "Escape" && !sc.hidden) sc.click();
    });
    this.el.addEventListener("input", (e) => {
      range(this, e.target, false);
    });
    this.el.addEventListener("change", (e) => {
      range(this, e.target, true);
    });
    // nothing on the page is rebuilt while a finger is on it: a tap that lands on a redrawn list is lost
    this.el.addEventListener(
      "pointerdown",
      () => {
        this.down = Date.now();
        this._armIdle();
      },
      true,
    );
    // a cancelled drag must not keep the page from updating, nor a finger lifted outside the page
    this.#up = (): void => {
      setTimeout(() => {
        this.down = 0;
        this.drag = null;
        this.seeking = null;
        if (this.pending) {
          this.pending = false;
          this.render();
        }
      }, 60);
    };
    for (const t of ["pointerup", "pointercancel"]) {
      this.el.addEventListener(t, this.#up, true);
      window.addEventListener(t, this.#up, true);
    }
    this.ro = new ResizeObserver(() => {
      this._layout();
    });
    this.ro.observe(this.el);
    this._onVp = () => {
      this._fit();
    };
    window.addEventListener("resize", this._onVp);
    window.visualViewport?.addEventListener("resize", this._onVp);
    this.resume();
  }

  /** One of the page's fixed parts, by its id or a selector. */
  $(s: string): HTMLElement {
    const e = this.#root.getElementById(s) ?? this.el.querySelector<HTMLElement>(s);
    if (!e) throw new Error(`${CARD_TAG}: music: no ${s}`);
    return e;
  }

  set hass(h: Hass | undefined) {
    if (!h) return;
    const old = this._h;
    this._h = h;
    this.locale = h.locale ?? null;
    const m = resolveMusic(h, this.cfg);
    if (m !== this.m) {
      // a player added to or deleted from Home Assistant
      this.m = m;
      this.base = musicEntities(m);
      this.ids = this.base;
      this.render(true);
      return;
    }
    if (
      !old ||
      old.connected !== h.connected ||
      this.ids.some((id) => old.states[id] !== h.states[id])
    )
      this.render();
  }

  get hass(): Hass | undefined {
    return this._h;
  }

  /** Stops the page's clocks while its view is not shown: Home Assistant keeps the view. */
  pause(): void {
    clearTimeout(this.chkT);
    this.sf?.stop();
    this.on = false;
    this.down = 0;
    this.drag = null;
    clearInterval(this.tick);
    clearTimeout(this.idle);
  }

  /** Starts the page again; it opens on what plays, else the room used last, as the first time. */
  resume(): void {
    this.on = true;
    clearInterval(this.tick);
    this.tick = setInterval(() => {
      this._tick();
    }, 1000);
    this.sel = null;
    this.sheet = null;
    this.layer = null;
    this.mopen = false;
    requestAnimationFrame(() => {
      this._fit();
    });
    setTimeout(() => {
      this._fit();
    }, 400);
    this._armIdle();
    this.render();
  }

  /** Stops the page for good. */
  destroy(): void {
    this.pause();
    this.ro.disconnect();
    for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, this.#up, true);
    window.removeEventListener("resize", this._onVp);
    window.visualViewport?.removeEventListener("resize", this._onVp);
  }

  // ---------- layout ----------

  /** Fits the page to the screen below Home Assistant's header: the lists inside it scroll, not it. */
  _fit(): void {
    (this.sf ??= new ScreenFit(this.el, 360)).fit();
  }

  _layout(): void {
    const r = this.el.getBoundingClientRect();
    const c = r.width < 760 || r.height < 520;
    if (c === this.compact) return;
    this.compact = c;
    this.el.classList.toggle("compact", c);
    // Now playing: a sheet on a tablet, its own screen on a phone
    if (c && this.sheet) {
      this.layer = this.sheet;
      this.sheet = null;
    }
    if (!c) {
      if (this.layer) this.sheet = this.layer;
      this.layer = null;
      this.mopen = false;
    }
    this.render(true);
  }

  /** Back to the house after the same idle time as the house; not on a phone, whose user reads. */
  _armIdle(): void {
    clearTimeout(this.idle);
    if (!this.on || !(this.idleSec > 0)) return;
    this.idle = setTimeout(() => {
      if (this.on && this.el.isConnected && !this.compact) this._home();
    }, this.idleSec * 1000);
  }

  _home(): void {
    this._nav(musicPath(this.m.back ?? "", location.pathname));
  }

  _nav(path: string): void {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  // ---------- rendering ----------

  /**
   * Draws a part of the page: lit changes only what changed, so an element keeps its focus and
   * a list someone scrolled stays where it is.
   */
  _set(el: HTMLElement, template: unknown): void {
    const scs = (): Element[] => [
      ...(el.matches(".scroll") ? [el] : []),
      ...el.querySelectorAll(".scroll"),
    ];
    const keep = this.fresh ? [] : scs().map((_, i) => keepPlace(() => scs()[i], { redraw: true }));
    render(template, el);
    for (const k of keep) k();
  }

  /** Draws the page; `force` draws it even under a finger. */
  render(force?: boolean): void {
    const h = this._h;
    if (!h) return;
    // a touch that never ended (the app put away mid-touch) holds it 8 s at most
    if (!force && ((this.down && Date.now() - this.down < 8000) || this.drag)) {
      this.pending = true;
      return;
    }
    const md = (this.md = musicModel(h, this.m, this.mem));
    const C = !!this.compact;
    this.ids = [...new Set([...this.base, ...md.groups.map((g) => g.coord)])];
    maWho(md, this.ctx);
    pick(this, md);
    settle(this, md);
    ctxCheck(this, md);
    const playing =
      md.groups.some((g) => g.playing) || !!md.speakers.length || !!md.stereo?.playing;
    const sa = mark(this, "stopall");
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-act="stop-all"]')) {
      b.disabled = !playing && !sa.b;
      b.classList.toggle("busy", !!sa.b);
      if (sa.b) {
        b.setAttribute("aria-busy", "true");
        b.dataset.bk = "stopall";
      } else {
        b.removeAttribute("aria-busy");
        delete b.dataset.bk;
      }
    }
    this.$("#banner").hidden = h.connected !== false;
    this._set(this.$("#list"), listHtml(this, md));
    this._set(this.$("#np"), barHtml(this, md));
    const sh = this.$("#sheet");
    const L = this.$("#layer");
    const M = this.$("#mlayer");
    this._set(this.$("#music"), C ? "" : playHtml(this, md, false));
    sh.hidden = C || !this.sheet;
    this._set(sh, sh.hidden || !this.sheet ? "" : sheetHtml(this, md, this.sheet, false));
    L.hidden = !C || !this.layer;
    this._set(L, L.hidden || !this.layer ? "" : sheetHtml(this, md, this.layer, true));
    M.hidden = !C || !this.mopen;
    this._set(M, M.hidden ? "" : playHtml(this, md, true));
    this.el.classList.toggle("haslayer", !L.hidden);
    this.el.classList.toggle("hasmusic", !M.hidden);
    this.el.classList.toggle("hassheet", !sh.hidden);
    this.fresh = false;
    // "Checking" ends at a known time: a redraw then, whether the page's clock runs or not
    const chk = md.groups
      .map((g) => g.who.status === "checking" && g.who.until)
      .filter((t): t is number => !!t);
    clearTimeout(this.chkT);
    if (chk.length)
      this.chkT = setTimeout(
        () => {
          this.render();
        },
        Math.max(50, Math.min(...chk) - Date.now() + 50),
      );
    positions(this);
    // a redrawn spinner goes on where it was
    for (const e of this.el.querySelectorAll<HTMLElement>("[data-bk]")) {
      const t0 = Number(this.busy?.get(String(e.dataset.bk))?.t0);
      e.style.setProperty("--bd", `-${String((Date.now() - t0) % 900)}ms`);
    }
    // the keyboard follows a sheet that opens or closes
    if (this.focusTo) {
      this.el.querySelector<HTMLElement>(this.focusTo)?.focus({ preventScroll: true });
      this.focusTo = null;
    }
  }

  _tick(): void {
    const md = this.md;
    if (!this.on || !md) return;
    positions(this);
    const n = Date.now();
    // what depends on time: "Checking" turns into "Unknown", a sleep timer runs out
    if (n - this.lastFull > 30000 || md.groups.some((g) => g.who.status === "checking")) {
      this.lastFull = n;
      this.render();
    }
    if (this.stTry?.phase === "starting" && n - this.stTry.t0 > 25000) {
      this.stTry.phase = "failed";
      this.render(true);
    }
    // something that never happened: back as it was
    if (this.busy?.size && [...this.busy.values()].some((b) => n - b.t0 > b.ms)) this.render(true);
  }
}
