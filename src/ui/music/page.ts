/**
 * The Music page: its own Home Assistant sub-view with this card on it (`page: music`).
 *
 * Three places, each with one job, and nothing moves by itself: Rooms (left; the main screen on a
 * phone) lists every room in the order of the configuration, with what plays or is ready there;
 * Music (right; its own screen on a phone) chooses where to play and what; the bar along the
 * bottom is the chosen room's music, and opens Now playing over the Music. The chosen room is the
 * room the page works with: the bar shows it and Music plays there.
 *
 * @packageDocumentation
 */

import { html, nothing, render, type TemplateResult } from "lit";
import type { Hass, HassEntity, HassLocale, HassMessage } from "../../core/hass.ts";
import { isLive } from "../../core/hass.ts";
import { isYaml, list, nonEmpty, num, or, str, text, yaml, type Yaml } from "../../core/values.ts";
import type { MusicConfig, MusicPersonConfig } from "../../config/music.ts";
import {
  LIKED,
  OFF,
  SP_CATS,
  and,
  mmss,
  musicEntities,
  musicModel,
  musicPath,
  plus,
  poss,
  resolveMusic,
  spLink,
  spType,
  spUri,
  type Group,
  type MusicMemory,
  type MusicModel,
  type MusicPerson,
  type Stereo,
  type Unit,
  type Who,
} from "../../model/music.ts";
import { ScreenFit, keepPlace } from "../fit.ts";
import { icon as ic, isMusicIcon, type MusicIcon } from "./icons.ts";
import { MUSIC_STYLE } from "./styles.ts";

export type { MusicMemory };

/** What the page is opened with. */
export interface MusicPageOptions {
  readonly music: MusicConfig;
  readonly ui?: { readonly idle?: Yaml };
}

/** Something on its way: a command sent, until what it asked for has happened. */
interface Busy {
  readonly t0: number;
  readonly until: ((md: MusicModel) => unknown) | null;
  /** What a play/pause button will be. */
  readonly want: boolean | null;
  readonly ms: number;
  /** What the snackbar says when it does not happen in time. */
  readonly fail: string | null;
  readonly label: string | null;
}

/** A control's look while its command is on its way. */
interface BusyMark {
  /** A class to add. */
  readonly c: string;
  readonly busy: "true" | typeof nothing;
  readonly bk: string | typeof nothing;
  readonly b: Busy | null;
}

/** A folder of the Spotify library, opened. */
interface SpPath {
  readonly id: string;
  readonly type: string;
  readonly n: string;
  readonly play?: boolean;
}

/** What Play music is set to: where, whose, and what. */
interface Plan {
  from: string | null;
  g: string | null;
  rooms: Set<string>;
  spk: string | null;
  last: unknown[];
  target: string;
  person: string;
  tab: string;
  path: SpPath[];
  open: Record<string, boolean>;
}

/** An item of Home Assistant's media browser. */
interface BrowseItem {
  readonly title: string;
  readonly media_content_id: string;
  readonly media_content_type: string;
  readonly media_class: string;
  readonly can_play: boolean;
  readonly can_expand: boolean;
  readonly thumbnail: string | null;
}

interface SpCache {
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly msg?: string;
  readonly items: readonly BrowseItem[];
  readonly at: number;
}

interface Queue {
  readonly coord: string | undefined;
  items: Yaml[];
  loading: boolean;
  n: number;
  error?: boolean;
}

/** What was started from here in a room: its name, until other music is queued there. */
interface CtxEntry {
  readonly n: string | undefined;
  readonly key: string | undefined;
  qs: number | null;
  readonly ma?: boolean;
  readonly p?: string;
}

/** A selection of Spotify music to play or add. */
interface SpSel {
  readonly key: string;
  readonly title: string;
  readonly uris: readonly string[];
  readonly type: string;
  readonly it?: BrowseItem;
  readonly all?: boolean;
  readonly ctx?: string | null;
  readonly ma?: string | null;
}

/** Where Play next and Add to queue add to. */
interface QueueTarget {
  readonly kind: "spotify" | "ma" | "sonos";
  readonly ent: string;
  readonly name: string;
}

interface StereoTry {
  phase: "starting" | "failed";
  readonly t0: number;
  readonly run: () => Promise<void>;
}

interface Started {
  readonly key: string;
  readonly coord: string;
  readonly what: string | null | undefined;
}

interface Volume {
  readonly kind: "g" | "r";
  readonly key: string;
  readonly v: number | null;
  readonly muted: boolean;
  readonly name: string;
}

/** The chosen room's music, for the bar. */
interface SelInfo {
  readonly id: string;
  readonly name: string;
  readonly names: readonly string[];
  readonly icons: readonly (string | null)[];
  title: string;
  by: string;
  from: string | null;
  readonly radio: boolean;
  who: MusicPerson | null;
  readonly pic: string | null;
  readonly playing: boolean;
  readonly paused: boolean;
  pp: boolean;
  skip: boolean;
  readonly vol: Volume | null;
  starting?: boolean;
}

/** What a transport row needs. */
interface Transport {
  readonly playing: boolean;
  readonly radio: boolean;
  readonly line: boolean;
  readonly shuffle: boolean;
  readonly repeat: string;
}

interface WhoView {
  readonly v: TemplateResult;
  readonly n: string;
  readonly s?: string;
  readonly dim?: 1;
}

interface MenuOption {
  readonly k: string;
  readonly n: string;
  readonly i: MusicIcon;
}

interface Snap {
  title: unknown;
  cid: unknown;
  playing: boolean;
}

/** What this tablet keeps: in localStorage, as JSON; a private window keeps nothing. */
const store = {
  get(k: string): unknown {
    try {
      const v = localStorage.getItem("house-music:" + k);
      return v === null ? undefined : (JSON.parse(v) as unknown);
    } catch {
      return undefined;
    }
  },
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem("house-music:" + k, JSON.stringify(v));
    } catch {
      // a private window: nothing is kept
    }
  },
};

function storedCtx(): Record<string, CtxEntry> {
  const out: Record<string, CtxEntry> = {};
  for (const [k, v] of Object.entries(yaml(store.get("ctx")))) {
    if (!isYaml(v)) continue;
    const qs = num(v.qs);
    const p = str(v.p);
    out[k] = {
      n: str(v.n),
      key: str(v.key),
      qs: qs ?? null,
      ...(v.ma === true ? { ma: true } : {}),
      ...(p !== undefined ? { p } : {}),
    };
  }
  return out;
}

function storedSleep(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(yaml(store.get("sleep"))))
    if (typeof v === "number") out[k] = v;
  return out;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function browseItem(v: Yaml): BrowseItem {
  return {
    title: str(v.title) ?? "",
    media_content_id: str(v.media_content_id) ?? "",
    media_content_type: str(v.media_content_type) ?? "",
    media_class: str(v.media_class) ?? "",
    can_play: v.can_play === true,
    can_expand: v.can_expand === true,
    thumbnail: nonEmpty(v.thumbnail),
  };
}

function errText(e: unknown): string {
  if (isYaml(e) && e.message) return text(e.message);
  return e ? text(e) : "";
}

/**
 * Renders a template into a box of its own, without lit's markers, so that what it makes can be
 * compared with what is there and moved in as setting the HTML would put it.
 */
function drawn(template: unknown): HTMLDivElement {
  const box = document.createElement("div");
  render(template, box);
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_COMMENT);
  const marks: Node[] = [];
  while (walker.nextNode()) marks.push(walker.currentNode);
  for (const m of marks) m.parentNode?.removeChild(m);
  return box;
}

/** An element the page redraws, with what it holds now. */
type Drawn = HTMLElement & { _h?: string };

/** The Music page, drawn in the card's shadow root. */
export class MusicPage {
  card: HTMLElement;
  cfg: MusicConfig;
  m: MusicConfig;
  idleSec: number;
  base: string[];
  ids: string[];
  mem: MusicMemory = {};
  sel: string | null = null;
  selAt = 0;
  selRooms: readonly string[] | null | undefined;
  sheet: string | null = null;
  layer: string | null = null;
  mopen = false;
  pl: Plan | null = null;
  drag: string | null = null;
  vt = 0;
  q: Queue | null = null;
  fav: {
    img: Record<string, string | null>;
    radio: Record<string, boolean>;
    at: number;
    busy?: boolean;
  } = { img: {}, radio: {}, at: 0 };
  spc: Record<string, SpCache> = {};
  stTry: StereoTry | null = null;
  on = true;
  ctx: Record<string, CtxEntry>;
  el: HTMLElement;
  md: MusicModel | undefined;
  busy: Map<string, Busy> | undefined;
  started: Started | undefined;
  compact: boolean | undefined;
  fresh = false;
  focusTo: string | null = null;
  down = 0;
  seeking: string | null = null;
  pending = false;
  sent: Record<string, number> | undefined;
  lastFull = 0;
  locale: HassLocale | null = null;
  sf: ScreenFit | undefined;
  ro: ResizeObserver;
  tick: ReturnType<typeof setInterval> | undefined;
  idle: ReturnType<typeof setTimeout> | undefined;
  chkT: ReturnType<typeof setTimeout> | undefined;
  snT: ReturnType<typeof setTimeout> | undefined;
  _h: Hass | undefined;
  readonly _onVp: () => void;
  readonly #root: ShadowRoot;

  constructor(card: HTMLElement, cfg: MusicPageOptions) {
    this.card = card;
    this.cfg = cfg.music;
    this.m = cfg.music;
    this.idleSec = Number(yaml(cfg.ui?.idle).seconds ?? 300);
    this.base = musicEntities(this.m);
    this.ids = this.base;
    this.ctx = storedCtx();
    const root = card.shadowRoot ?? card.attachShadow({ mode: "open" });
    this.#root = root;
    const style = document.createElement("style");
    style.textContent = MUSIC_STYLE;
    root.replaceChildren(
      style,
      ...drawn(html`
      <ha-card class="mu">
        <div class="top">
          <button type="button" class="home" data-act="home" aria-label="Back to the house" title="Back to the house">${ic("home", 28)}</button>
          <span class="sp"></span>
          <button type="button" class="btn" data-act="stop-all">${ic("stop")}Stop all music</button>
        </div>
        <div class="cols"><div class="list scroll" id="list"></div><section class="pane" id="pane" aria-label="Music"><div class="mus" id="music"></div><div class="sheet" id="sheet" role="region" aria-label="Now playing" hidden></div></section></div>
        <div class="np" id="np" role="region" aria-label="Now playing"></div>
        <div class="bar"><button type="button" class="btn light" data-act="play-new">${ic("play")}Play music</button><button type="button" class="btn" data-act="stop-all">${ic("stop")}Stop all music</button></div>
        <div class="layer mlayer" id="mlayer" hidden></div>
        <div class="layer nlayer" id="layer" hidden></div>
        <div class="snack" id="snack" role="status" hidden><span></span><button type="button"></button></div>
        <div class="banner" id="banner" role="status" hidden><span class="spin"></span><span>Reconnecting to Home Assistant… The buttons work again as soon as it is back.</span></div>
        <div class="scrim" id="scrim" hidden></div>
      </ha-card>`).childNodes,
    );
    const mu = root.querySelector<HTMLElement>(".mu");
    if (!mu) throw new Error("house-view-card music: the page was not drawn");
    this.el = mu;
    this.el.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest("[data-act]") : null;
      if (!(b instanceof HTMLElement) || !this.el.contains(b)) return;
      if (
        (b instanceof HTMLButtonElement && b.disabled) ||
        b.getAttribute("aria-disabled") === "true"
      )
        return;
      this._act(b.dataset.act ?? "", b.dataset);
    });
    this.el.addEventListener("keydown", (e) => {
      const sc = this.$("#scrim");
      if (e.key === "Escape" && !sc.hidden) sc.click();
    });
    this.el.addEventListener("input", (e) => {
      this._range(e.target, false);
    });
    this.el.addEventListener("change", (e) => {
      this._range(e.target, true);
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
    const up = (): void => {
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
      this.el.addEventListener(t, up, true);
      window.addEventListener(t, up, true);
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
  $(s: string): Drawn {
    const e = this.#root.getElementById(s) ?? this.el.querySelector<HTMLElement>(s);
    if (!e) throw new Error(`house-view-card music: no ${s}`);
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
    this.sf?.destroy();
    this.ro.disconnect();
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

  /** Redraws an element only when what it shows changed; a list someone scrolled stays put. */
  _set(el: Drawn, template: unknown): boolean {
    const box = drawn(template);
    const markup = box.innerHTML;
    if (el._h === markup) return false;
    const scs = (): Element[] => [
      ...(el.matches(".scroll") ? [el] : []),
      ...el.querySelectorAll(".scroll"),
    ];
    const keep = this.fresh ? [] : scs().map((_, i) => keepPlace(() => scs()[i], { redraw: true }));
    el._h = markup;
    el.replaceChildren(...box.childNodes);
    for (const k of keep) k();
    return true;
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
    this._maWho(md);
    this._pick(md);
    this._settle(md);
    this._ctxCheck(md);
    const playing =
      md.groups.some((g) => g.playing) || !!md.speakers.length || !!md.stereo?.playing;
    const sa = this._b("stopall");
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
    this._set(this.$("#list"), this._listHtml(md));
    this._set(this.$("#np"), this._barHtml(md));
    const sh = this.$("#sheet");
    const L = this.$("#layer");
    const M = this.$("#mlayer");
    this._set(this.$("#music"), C ? "" : this._playHtml(md, false));
    sh.hidden = C || !this.sheet;
    this._set(sh, sh.hidden || !this.sheet ? "" : this._sheetHtml(md, this.sheet, false));
    L.hidden = !C || !this.layer;
    this._set(L, L.hidden || !this.layer ? "" : this._sheetHtml(md, this.layer, true));
    M.hidden = !C || !this.mopen;
    this._set(M, M.hidden ? "" : this._playHtml(md, true));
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
    this._positions();
    // a redrawn spinner goes on where it was
    for (const e of this.el.querySelectorAll<HTMLElement>("[data-bk]")) {
      const b = this.busy?.get(e.dataset.bk ?? "");
      if (b) e.style.setProperty("--bd", `-${String((Date.now() - b.t0) % 900)}ms`);
    }
    // the keyboard follows a sheet that opens or closes
    if (this.focusTo) {
      this.el.querySelector<HTMLElement>(this.focusTo)?.focus({ preventScroll: true });
      this.focusTo = null;
    }
  }

  /** The room the page works with: a tap chooses it; on opening, what plays, else the room used last. */
  _pick(md: MusicModel): void {
    const ok = (id: string): boolean =>
      id === "stereo"
        ? !!md.stereo
        : md.groups.some((g) => g.id === id) || md.spk.some((u) => u.id === id && this._spkCard(u));
    if (this.sel && !ok(this.sel)) {
      // its group changed coordinator (a room left or joined): follow its rooms
      const g = (this.selRooms ?? []).map((r) => md.groupOf[r]).find(Boolean);
      this.sel = g ? g.id : null;
      if (this.sel) this._syncPl();
    }
    if (!this.sel) {
      const last = str(store.get("lastSel"));
      const lg = last === undefined ? undefined : md.groupOf[last];
      const lu = lg && (!lg.spk || this._spkCard(lg)) ? lg : null;
      const g =
        md.groups.find((x) => x.playing) ??
        md.spk.find((u) => this._spkCard(u) && u.playing) ??
        (md.stereo?.playing ? { id: "stereo" } : null) ??
        (last === "stereo" && md.stereo ? { id: "stereo" } : lu) ??
        md.listed[0] ??
        md.groups[0];
      this.sel = g?.id ?? (md.stereo ? "stereo" : null);
      if (this.sel) this._syncPl();
    }
    if (!this.pl) this._newPl();
    if (this.sel && this.sel !== "stereo") this.selRooms = md.unit(this.sel)?.members;
    const qok = md.groups.some((g) => g.id === this.q?.coord && g.listed);
    if (this.sheet === "queue" && !qok) this.sheet = "now";
    if (this.layer === "queue" && !qok) this.layer = "now";
  }

  _who(w: Who | undefined, big?: boolean): WhoView | null {
    const p = w?.p;
    if (w?.status === "known" && p)
      return {
        v: this._av(p, big),
        n: p.name,
        s:
          w.why === "sonos"
            ? `${poss(p.name)} account`
            : w.why === "ma"
              ? "Through Music Assistant"
              : `${poss(p.name)} Spotify`,
      };
    if (w?.status === "checking")
      return {
        v: html`<span class="ring${big ? " big" : ""}" aria-hidden="true"></span>`,
        n: big ? "Checking who is playing…" : "Checking",
        s: "Spotify can take up to 30 s to tell",
        dim: 1,
      };
    if (w?.status === "unknown")
      return {
        v: html`<span class="av q${big ? " big" : ""}" aria-hidden="true">${ic("help", 28)}</span>`,
        n: "Unknown",
        dim: 1,
        s:
          w.why === "radio"
            ? "Radio isn't linked to anyone"
            : w.why === "connect"
              ? "Spotify not linked"
              : w.why === "ma"
                ? "Started in Music Assistant"
                : "Not linked to anyone",
      };
    return null;
  }

  /** Music Assistant or Sonos: the choice on this tablet (Play through), else the first allowed. */
  get via(): string {
    const pt = this.m.play_through;
    const v = store.get("via");
    return typeof v === "string" && pt.some((x) => x === v) ? v : (pt[0] ?? "sonos");
  }

  get sonosOk(): boolean {
    return this.m.play_through.includes("sonos");
  }

  /** A player's Music Assistant player, when Music Assistant is chosen and answers. */
  _maUse(id: string): string | null {
    const x = this.m.ma?.[id];
    return this.via === "assistant" && x && isLive(this._h?.states[x]) ? x : null;
  }

  /** Whether a speaker is a card, a place to play; else it shows only while it plays. */
  _spkCard(u: Unit): boolean {
    return !!u.maId && (!!u.ma || !!this._maUse(u.id));
  }

  /** Music started here through Music Assistant: whose it is, which Music Assistant does not say. */
  _maWho(md: MusicModel): void {
    for (const u of [...md.groups, ...md.spk])
      if (u.ma) {
        const c = this.ctx[u.coord];
        const p = c?.ma && c.p ? md.people.find((x) => x.person === c.p) : null;
        if (p) u.who = { p, status: "known", why: "ma" };
      }
  }

  _av(p: MusicPerson | null | undefined, big?: boolean): TemplateResult {
    return p?.pic
      ? html`<img class="av${big ? " big" : ""}" src="${p.pic}" alt="">`
      : html`<span class="av${big ? " big" : ""}" aria-hidden="true">${or(p?.ini, "?")}</span>`;
  }

  _offCard(name: string): TemplateResult {
    return html`<div class="grow idle off"><span class="gmain" role="img" aria-label="${name}: unavailable"><span class="cover">${ic("offline", 22)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${name}</span></span></span><span class="gq"><span class="gt">Unavailable</span></span></span></span></div>`;
  }

  _listHtml(md: MusicModel): TemplateResult {
    const sel = this.sel;
    const cards: TemplateResult[] = [];
    const seen = new Set<string>();
    // every room, always in the order of the configuration: nothing moves when music starts
    for (const r of md.rooms) {
      if (seen.has(r.id)) continue;
      const g = r.ok ? md.groupOf[r.id] : null;
      if (!g) {
        cards.push(this._offCard(r.name));
        continue;
      }
      g.members.forEach((id) => seen.add(id));
      cards.push(this._card(g, sel === g.id));
    }
    if (md.stereo) cards.push(this._stereoCard(md.stereo, sel === "stereo"));
    // speakers: one with a Music Assistant player is a place to play; the others only while they play
    const mas = md.spk
      .filter((u) => this._spkCard(u))
      .map((u) => (u.ok ? this._card(u, sel === u.id) : this._offCard(u.name)));
    const rows = md.speakers
      .filter((x) => !this._spkCard(x))
      .map((x) => {
        const k = this._b(`spk:${x.id}`);
        return html`<div class="srow"><button type="button" class="smain" data-act="info" data-e="${x.id}" aria-label="${x.name}: ${x.title}">
      <span class="sico">${this._big(x.icon)}</span><span class="stx"><b>${x.name}</b><span>${x.paused ? "Paused · " : ""}${x.title}</span></span></button>
      <button type="button" class="pill${k.c}" aria-busy=${k.busy} data-bk=${k.bk} data-act="stop-spk" data-e="${x.id}" aria-label="Stop ${x.name}">${ic("stop", 20)}Stop</button></div>`;
      });
    const spk = [...mas, ...rows];
    return html`<h2 class="lh">Sonos</h2>${cards}${spk.length ? html`<h2 class="lh more">Google</h2>${spk}` : ""}`;
  }

  /** Where it plays: each room with its area's icon, as easy to read as what plays there. */
  _where(
    names: readonly string[],
    icons: readonly (string | null)[] | undefined,
  ): TemplateResult[] {
    return names.map((n, i) => {
      const icn = icons?.[i];
      return html`<span class="rmn">${icn ? html`<ha-icon icon="${icn}"></ha-icon>` : ic("speaker", 20)}<span>${n}</span></span>`;
    });
  }

  /** What plays: the song and who sings it, and where it comes from when that is known. */
  _what(title: string, by: string, from: string | null, radio: boolean): TemplateResult {
    return html`<span class="gq"><span class="gt">${title}${by && by !== title ? html`<span class="by"> · ${by}</span>` : ""}</span></span>${from ? html`<span class="gc">${ic(radio ? "radio" : "queue", 16)}<span>${from}</span></span>` : ""}`;
  }

  /** The playlist or station, else what was started here. */
  _from(g: Unit): string | null {
    return g.list ?? g.station ?? this.ctx[g.coord]?.n ?? null;
  }

  /** A room with nothing: its icon where the cover would be. */
  _big(icon: string | null | undefined): TemplateResult {
    return icon ? html`<ha-icon icon="${icon}"></ha-icon>` : ic("speaker", 22);
  }

  /** A room or a group: where, what plays or is ready there, whose it is, and play/pause. */
  _card(g: Unit, cur: boolean): TemplateResult {
    const id = g.id;
    const txt = and(g.names);
    const sn = this._startingIn(id);
    const cls = `grow${g.listed || sn ? "" : " idle"}${cur ? " sel" : ""}`;
    const current = cur ? "true" : nothing;
    if (sn)
      return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: starting ${sn}" aria-busy="true"><span class="cover">${ic("note", 28)}</span><span class="gtx"><span class="gw">${this._where(g.names, g.icons)}</span><span class="gq"><span class="gt sti">Starting ${sn}…</span></span></span></button>${this._spinBtn("rb", 28)}</div>`;
    if (!g.listed)
      return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: not playing"><span class="cover">${this._big(g.icons[0])}</span><span class="gtx"><span class="gw">${g.names.map((n) => html`<span class="rmn"><span>${n}</span></span>`)}</span><span class="gq"><span class="gt">Not playing</span></span></span></button></div>`;
    // paused: whose it was, when that is known (no "Checking" on old music)
    const w = g.playing || g.who.status === "known" ? this._who(g.who) : null;
    return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: ${g.title}${w ? ", " + w.n : ""}${g.playing ? "" : ", paused"}">
      <span class="cover">${g.pic ? html`<img src="${g.pic}" alt="" loading="lazy">` : ic("note", 28)}</span>
      <span class="gtx"><span class="gw">${this._where(g.names, g.icons)}</span>${this._what(g.title, g.by, this._from(g), g.radio)}</span>
      ${w ? html`<span class="who" title="${w.n}">${w.v}</span>` : ""}</button>
      ${this._ppBtn("rb", id, g.playing, txt, 28)}</div>`;
  }

  /** Music on its way: the ring where play/pause will be. */
  _spinBtn(cls: string, size: number): TemplateResult {
    return html`<button type="button" class="${cls} busy" aria-busy="true" aria-label="Starting" disabled>${ic("pause", size)}</button>`;
  }

  /** Play/pause: what it will be shows at once, with the ring until the room does it. */
  _ppBtn(cls: string, id: string, playing: boolean, name: string, size: number): TemplateResult {
    const k = this._b(`pp:${id}`);
    const on = k.b ? k.b.want : playing;
    return html`<button type="button" class="${cls}${k.c}" aria-busy=${k.busy} data-bk=${k.bk} data-act="pp" data-g="${id}" aria-label="${on ? "Pause" : "Play"}${name ? " " + name : ""}">${ic(on ? "pause" : "play", size)}</button>`;
  }

  _stState(st: Stereo): string {
    return !st.ok
      ? "Unavailable"
      : st.idle
        ? "On · not playing"
        : st.tv
          ? "On · the TV is using it"
          : st.on
            ? "On"
            : "Off";
  }

  _stereoCard(st: Stereo, cur: boolean): TemplateResult {
    const current = cur ? "true" : nothing;
    const sel = cur ? " sel" : "";
    const sn = this._startingIn("stereo");
    if (sn)
      return html`<div class="grow${sel}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: starting" aria-busy="true"><span class="cover">${ic("note", 28)}</span><span class="gtx"><span class="gw">${this._where([st.name], [st.icon])}</span><span class="gq"><span class="gt sti">Starting ${sn}…</span></span></span></button>${this._spinBtn("rb", 28)}</div>`;
    const cls = `grow${st.active ? "" : " idle"}${sel}`;
    if (st.active) {
      // music plays there, or is paused: like a room
      const w = st.playing || st.who.status === "known" ? this._who(st.who) : null;
      return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: ${st.title}${w ? ", " + w.n : ""}${st.playing ? "" : ", paused"}">
        <span class="cover">${st.pic ? html`<img src="${st.pic}" alt="" loading="lazy">` : ic("note", 28)}</span>
        <span class="gtx"><span class="gw">${this._where([st.name], [st.icon])}</span>${this._what(st.title, st.by, st.list, false)}</span>
        ${w ? html`<span class="who" title="${w.n}">${w.v}</span>` : ""}</button>
        ${this._ppBtn("rb", "stereo", st.playing, st.name, 28)}</div>`;
    }
    const s = this._stState(st);
    const ko = this._b("stoff");
    // on, with nothing playing: one tap switches it off
    const pw = st.idle
      ? html`<button type="button" class="rb${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff" aria-label="Turn off ${st.name}" title="Turn off">${ic("power", 26)}</button>`
      : "";
    return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: ${s.toLowerCase()}"><span class="cover">${this._big(st.icon)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${st.name}</span></span></span><span class="gq"><span class="gt">${s}</span></span></span></button>${pw}</div>`;
  }

  /** The chosen room's music, for the bar. */
  _selInfo(md: MusicModel): SelInfo | null {
    if (this.sel === "stereo") {
      const st = md.stereo;
      if (!st) return null;
      const w = st.active && st.who.status === "known" ? (st.who.p ?? null) : null;
      return {
        id: "stereo",
        name: st.name,
        names: [st.name],
        icons: [st.icon],
        title: st.active ? st.title : this._stState(st),
        by: st.active ? st.by : "",
        from: st.active ? st.list : null,
        radio: false,
        who: w,
        pic: st.active ? st.pic : null,
        playing: st.playing,
        paused: st.paused,
        pp: st.active,
        skip: st.active && !!st.sp,
        vol: st.on
          ? { kind: "r", key: st.c.entity, v: st.vol, muted: st.muted, name: st.name }
          : null,
      };
    }
    const g = md.unit(this.sel);
    if (!g) return null;
    const A = (id: string): Yaml => this._h?.states[id]?.attributes ?? {};
    const multi = g.members.length > 1;
    const vols = g.members.map((id) => num(A(id).volume_level) ?? 0);
    const w = g.listed && g.who.status === "known" ? (g.who.p ?? null) : null;
    return {
      id: g.id,
      name: and(g.names),
      names: g.names,
      icons: g.icons,
      title: g.listed ? g.title : "Not playing",
      by: g.listed ? g.by : "",
      from: g.listed ? this._from(g) : null,
      radio: g.radio,
      who: w,
      pic: g.listed ? g.pic : null,
      playing: g.playing,
      paused: g.paused,
      pp: g.listed,
      skip: g.listed && !g.radio && !g.line,
      vol: multi
        ? {
            kind: "g",
            key: g.id,
            v: vols.reduce((a, b) => a + b, 0) / vols.length,
            muted: g.members.every((id) => !!A(id).is_volume_muted),
            name: "the group",
          }
        : {
            kind: "r",
            key: g.id,
            v: num(A(g.id).volume_level) ?? null,
            muted: !!A(g.id).is_volume_muted,
            name: g.names[0] ?? "",
          },
    };
  }

  _volInput(kind: "g" | "r", key: string, v: number, name: string): TemplateResult {
    return html`<input type="range" min="0" max="100" step="1" value="${v}" style="--v:${v}%" data-gvol=${kind === "g" ? key : nothing} data-vol=${kind === "g" ? nothing : key} aria-label="Volume, ${name}">`;
  }

  _barHtml(md: MusicModel): TemplateResult | "" {
    const C = !!this.compact;
    const x = this._selInfo(md);
    if (!x) return "";
    const open = C ? !!this.layer : !!this.sheet;
    const id = x.id;
    const sn = this._startingIn(x.id);
    if (sn) {
      x.title = `Starting ${sn}…`;
      x.by = "";
      x.from = null;
      x.who = null;
      x.pp = true;
      x.skip = false;
      x.starting = true;
    }
    const kp = this._b(`prev:${x.id}`);
    const kn = this._b(`next:${x.id}`);
    const tr = !x.pp
      ? ""
      : html`${x.skip && !C ? html`<button type="button" class="tb big${kp.c}" aria-busy=${kp.busy} data-bk=${kp.bk} data-act="prev" data-g="${id}" aria-label="Previous song">${ic("prev", 30)}</button>` : ""}${x.starting ? this._spinBtn("pp", C ? 28 : 32) : this._ppBtn("pp", x.id, x.playing, x.name, C ? 28 : 32)}${x.skip && !C ? html`<button type="button" class="tb big${kn.c}" aria-busy=${kn.busy} data-bk=${kn.bk} data-act="next" data-g="${id}" aria-label="Next song">${ic("next", 30)}</button>` : ""}`;
    let vol: TemplateResult | "" = "";
    if (!C && x.vol) {
      const v = Math.round(or(x.vol.v, 0) * 100);
      const act = x.vol.kind === "g" ? "g" : "";
      vol = html`<div class="npv"><button type="button" class="ib${x.vol.muted ? " on" : ""}" data-act="${act}mute" data-e="${x.vol.key}" aria-label="Mute ${x.vol.name}" aria-pressed="${String(x.vol.muted)}">${ic(x.vol.muted ? "volOff" : "volHigh", 22)}</button>
        ${this._volInput(x.vol.kind, x.vol.key, v, x.vol.name)}<span class="vp" data-pct="${x.vol.key}">${v}%</span></div>`;
    }
    const cover = x.pic
      ? html`<img src="${x.pic}" alt="">`
      : x.pp
        ? ic("note", C ? 24 : 28)
        : this._big(x.icons[0]);
    const what = x.starting
      ? html`<span class="gq"><span class="gt sti">${x.title}</span></span>`
      : x.pp
        ? this._what(x.title, x.by, x.from, x.radio)
        : html`<span class="gq none"><span class="gt">${x.title}</span></span>`;
    return html`<button type="button" class="npi" data-act="np" aria-expanded="${String(open)}" aria-label="${open ? "Close" : "Open"} Now playing: ${x.name}"><span class="cover">${cover}</span>
      <span class="gtx"><span class="gw">${this._where(x.names, x.icons)}</span>${what}</span></button>${x.who && !x.starting ? html`<span class="who" title="${x.who.name}">${this._av(x.who)}</span>` : ""}<div class="nptr">${tr}</div>${vol}
      <button type="button" class="ib npx" data-act="np" aria-expanded="${String(open)}" aria-label="${open ? "Close" : "Open"} Now playing" title="Now playing">${ic("chevron")}</button>`;
  }

  /** Now playing, or its queue: over the Music on a tablet, its own screen on a phone. */
  _sheetHtml(md: MusicModel, kind: string, compact: boolean): TemplateResult | "" {
    if (kind === "queue") return this._queueHtml(md, compact);
    if (this.sel === "stereo") return md.stereo ? this._stereoHtml(md, md.stereo, compact) : "";
    const g = md.unit(this.sel);
    return g ? this._groupHtml(md, g, compact) : "";
  }

  _close(compact: boolean): TemplateResult {
    return html`<button type="button" class="ib${compact ? " flat" : ""} npc" data-act="npclose" aria-label="Close Now playing" title="Close">${ic("chevron")}</button>`;
  }

  _sleepEnd(coord: string): number | null {
    const t = storedSleep()[coord];
    return t && t > Date.now() ? t : null;
  }

  /** A time of day in Home Assistant's language and 12/24 hour setting. */
  _hhmm(t: number): string {
    const l = this.locale ?? {};
    const h12 = l.time_format === "12" ? true : l.time_format === "24" ? false : undefined;
    return new Date(t).toLocaleTimeString(or(l.language, []), {
      hour: "2-digit",
      minute: "2-digit",
      ...(h12 !== undefined ? { hour12: h12 } : {}),
    });
  }

  _transport(g: Transport, id: string): TemplateResult {
    const pp = this._ppBtn("pp", id, g.playing, "", 34);
    // radio: nothing to skip, seek or shuffle
    if (g.radio || g.line) return html`<div class="tr solo">${pp}</div>`;
    const rep: [MusicIcon, string] =
      g.repeat === "all"
        ? ["repeat", "Repeat: all"]
        : g.repeat === "one"
          ? ["repeatOne", "Repeat: one song"]
          : ["repeat", "Repeat: off"];
    const k = (a: string): BusyMark => this._b(`${a}:${id}`);
    const ks = k("shuffle");
    const kp = k("prev");
    const kn = k("next");
    const kr = k("repeat");
    return html`<div class="tr"><button type="button" class="tb${g.shuffle ? " on" : ""}${ks.c}" aria-busy=${ks.busy} data-bk=${ks.bk} data-act="shuffle" data-g="${id}" aria-label="Shuffle" aria-pressed="${String(g.shuffle)}">${ic("shuffle")}</button>
      <button type="button" class="tb big${kp.c}" aria-busy=${kp.busy} data-bk=${kp.bk} data-act="prev" data-g="${id}" aria-label="Previous song">${ic("prev", 32)}</button>${pp}
      <button type="button" class="tb big${kn.c}" aria-busy=${kn.busy} data-bk=${kn.bk} data-act="next" data-g="${id}" aria-label="Next song">${ic("next", 32)}</button>
      <button type="button" class="tb${g.repeat !== "off" ? " on" : ""}${kr.c}" aria-busy=${kr.busy} data-bk=${kr.bk} data-act="repeat" data-g="${id}" aria-label="${rep[1]}">${ic(rep[0])}</button></div>`;
  }

  _seek(g: Unit, id: string): TemplateResult | "" {
    if (g.radio || g.line || !(g.dur > 0)) return "";
    return html`<div class="seek"><span class="tc" data-cur="${id}">${mmss(g.pos)}</span><input type="range" min="0" max="${Math.round(g.dur)}" step="1" data-seek="${id}" aria-label="Position in the song" aria-valuetext="${mmss(g.pos)} of ${mmss(g.dur)}"><span class="tc end">${mmss(g.dur)}</span></div>`;
  }

  _whoLine(w: WhoView | null): TemplateResult | "" {
    return w
      ? html`<div class="wl">${w.v}<span class="wt"><b>${w.n}</b>${w.s ? html`<small>${w.s}</small>` : ""}</span></div>`
      : "";
  }

  _groupHtml(md: MusicModel, g: Unit, compact: boolean): TemplateResult {
    const id = g.id;
    const w = g.listed ? this._who(g.who, true) : null;
    const end = g.spk ? null : this._sleepEnd(g.coord);
    const qok = g.listed && !g.ma && !g.radio && !g.connect && !g.line && (g.qsize ?? 0) > 0;
    const art = html`<div class="art">${g.listed && g.pic ? html`<img src="${g.pic}" alt="">` : ic(g.listed ? "note" : "speaker", compact ? 44 : 64)}</div>`;
    const whoH = this._whoLine(w);
    const from = g.listed ? this._from(g) : null;
    const sub = !g.listed
      ? ""
      : html`${g.radio ? html`<div class="live"><i></i>Live radio</div>` : g.artist ? html`<div class="t2">${g.artist}</div>` : ""}${from ? html`<div class="t3">${ic(g.radio ? "radio" : "queue", 18)}<span>${from}</span></div>` : ""}`;
    const other = g.listed ? "Play something else" : "Play music";
    const sleepLbl = end ? `Stops ${this._hhmm(end)}` : "Sleep timer";
    const sleepB =
      !g.listed || g.spk
        ? ""
        : compact
          ? html`<button type="button" class="ib${end ? " on" : " flat"}" data-act="sleep" data-g="${id}" aria-label="${end ? `Sleep timer: music stops at ${this._hhmm(end)}` : "Sleep timer"}">${ic("sleep")}</button>`
          : html`<button type="button" class="pill${end ? " on" : ""}" data-act="sleep" data-g="${id}">${ic("sleep", 22)}${sleepLbl}</button>`;
    const kc = this._b(`clear:${g.coord}`);
    const clr = !g.listed
      ? ""
      : compact
        ? html`<button type="button" class="ib flat${kc.c}" aria-busy=${kc.busy} data-bk=${kc.bk} data-act="clear" data-g="${id}" aria-label="Clear ${and(g.names)}" title="Clear">${ic("clear")}</button>`
        : html`<button type="button" class="pill${kc.c}" aria-busy=${kc.busy} data-bk=${kc.bk} data-act="clear" data-g="${id}">${ic("clear", 22)}Clear</button>`;
    const head = compact
      ? html`<div class="ph">${this._close(true)}<span style="flex:1"></span>${clr}${qok ? html`<button type="button" class="ib flat" data-act="queue" data-g="${id}" aria-label="Queue">${ic("queue")}</button>` : ""}${sleepB}</div>`
      : html`<div class="ph">${this._close(false)}<h2 class="pt gw">${this._where(g.names, g.icons)}</h2>${qok ? html`<button type="button" class="pill" data-act="queue" data-g="${id}">${ic("queue", 22)}Queue</button>` : ""}${sleepB}
          ${clr}<button type="button" class="pill" data-act="else" data-g="${id}">${ic("other", 22)}${other}</button></div>`;
    const t1 = g.listed ? g.title : "Not playing";
    const ctl = g.listed ? html`${this._seek(g, id)}${this._transport(g, id)}` : "";
    const hero = compact
      ? html`<h1 class="pt1 gw">${this._where(g.names, g.icons)}</h1><div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}</div></div>${ctl}
         <button type="button" class="full" data-act="else" data-g="${id}">${ic("other", 22)}${other}</button>`
      : html`<div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}${ctl}</div></div>`;
    const A: Yaml = this._h?.states[g.id]?.attributes ?? {};
    // a speaker: its own volume, as it is never grouped
    const rooms = g.spk
      ? html`<h3 class="sh">Volume</h3><div class="vrows">${this._volRow("r", g.id, "Volume", num(A.volume_level) ?? null, !!A.is_volume_muted, compact, g.id, false)}</div>`
      : html`<h3 class="sh">Speakers</h3>${this._roomsHtml(md, g, compact)}`;
    return html`${head}<div class="pb scroll${compact ? " wide" : ""}">${hero}${rooms}</div>`;
  }

  _volRow(
    kind: "g" | "r",
    id: string,
    name: string,
    vol: number | null,
    muted: boolean,
    compact: boolean,
    gid: string,
    canRemove: boolean,
  ): TemplateResult {
    const v = Math.round(or(vol, 0) * 100);
    const act = kind === "g" ? "g" : "";
    const key = kind === "g" ? gid : id;
    const lbl = kind === "g" ? "the group" : name;
    const mute = html`<button type="button" class="ib${muted ? " on" : ""}" data-act="${act}mute" data-e="${key}" aria-label="Mute ${lbl}" aria-pressed="${String(muted)}">${ic(muted ? "volOff" : "volHigh", 22)}</button>`;
    const dn = html`<button type="button" class="ib" data-act="${act}vdn" data-e="${key}" aria-label="${kind === "g" ? "Group" : name} volume down">${ic("minus", 22)}</button>`;
    const up = html`<button type="button" class="ib" data-act="${act}vup" data-e="${key}" aria-label="${kind === "g" ? "Group" : name} volume up">${ic("plus", 22)}</button>`;
    const rng = this._volInput(kind, key, v, lbl);
    const pct = html`<span class="vp" data-pct="${key}">${muted && compact ? "Muted · " : ""}${v}%</span>`;
    const nm = kind === "g" ? "Group volume" : name;
    if (compact) {
      const kr = this._b(`rm:${id}`);
      const more = canRemove
        ? html`<button type="button" class="ib flat${kr.c}" aria-busy=${kr.busy} data-bk=${kr.bk} data-act="roommenu" data-e="${id}" data-g="${gid}" aria-label="More for ${name}" aria-haspopup="dialog">${ic("dots", 22)}</button>`
        : "";
      return html`<div class="vcard${kind === "g" ? " grp" : ""}"><div class="vl1"><span class="vn">${nm}</span>${pct}${more}</div><div class="vl2">${mute}${dn}${rng}${up}</div></div>`;
    }
    const kx = this._b(`rm:${id}`);
    const rm = canRemove
      ? html`<button type="button" class="rm${kx.c}" aria-busy=${kx.busy} data-bk=${kx.bk} data-act="remove" data-e="${id}" data-g="${gid}" aria-label="Take ${name} out of the group">${ic("close", 22)}</button>`
      : html`<span class="vx"></span>`;
    return html`<div class="vrow${kind === "g" ? " grp" : ""}"><span class="vn">${nm}</span>${mute}${dn}${rng}${up}${pct}${rm}</div>`;
  }

  _roomsHtml(md: MusicModel, g: Unit, compact: boolean): TemplateResult {
    const A = (id: string): Yaml => this._h?.states[id]?.attributes ?? {};
    const multi = g.members.length > 1;
    const vols = g.members.map((id) => num(A(id).volume_level) ?? 0);
    const avg = vols.reduce((a, b) => a + b, 0) / (vols.length || 1);
    const rows: TemplateResult[] = [];
    if (multi)
      rows.push(
        this._volRow(
          "g",
          g.id,
          "Group volume",
          avg,
          g.members.every((id) => !!A(id).is_volume_muted),
          compact,
          g.id,
          false,
        ),
      );
    for (const id of g.members)
      rows.push(
        this._volRow(
          "r",
          id,
          md.rooms.find((r) => r.id === id)?.name ?? str(A(id).friendly_name) ?? id,
          num(A(id).volume_level) ?? null,
          !!A(id).is_volume_muted,
          compact,
          g.id,
          multi,
        ),
      );
    const others = md.rooms.filter((r) => !g.members.includes(r.id));
    const chips = others.map((r) => {
      const busy = r.busy ? (r.busy.who.p ? `${r.busy.who.p.name} is playing` : "playing") : "";
      const ka = this._b(`add:${r.id}`);
      return html`<button type="button" class="chip${ka.c}" aria-busy=${ka.busy} data-bk=${ka.bk} data-act="add" data-e="${r.id}" data-g="${g.id}" ?disabled=${!r.ok} aria-label="Add ${r.name} to the group${busy ? `. ${busy} there` : ""}${r.ok ? "" : ", unavailable"}">${ic("plus", 20)}${r.name}${busy ? html`<span class="c3"> · ${busy}</span>` : ""}${r.ok ? "" : html`<span class="c3"> · unavailable</span>`}</button>`;
    });
    return html`<div class="vrows">${rows}</div>${others.length ? html`<div class="chips">${compact ? "" : html`<span class="lbl">Add a speaker:</span>`}${chips}</div>` : ""}`;
  }

  _stereoHtml(_md: MusicModel, st: Stereo, compact: boolean): TemplateResult {
    const w = st.active ? this._who(st.who, true) : null;
    const sp = st.sp ? this._h?.states[st.sp] : undefined;
    // the transport goes through the person's Spotify while it plays there
    const ctl = !!sp;
    const g: Transport = {
      playing: st.playing,
      radio: !ctl,
      line: false,
      shuffle: !!sp?.attributes.shuffle,
      repeat: nonEmpty(sp?.attributes.repeat) ?? "off",
    };
    const art = html`<div class="art">${st.active && st.pic ? html`<img src="${st.pic}" alt="">` : ic(st.active ? "note" : "speaker", compact ? 44 : 64)}</div>`;
    const whoH = this._whoLine(w);
    const src = nonEmpty(st.src) ?? (st.src ? text(st.src) : "");
    const state = st.idle ? `On${src ? ` · ${src}` : ""}` : this._stState(st);
    const sub = st.active
      ? html`${st.artist ? html`<div class="t2">${st.artist}</div>` : ""}${st.list ? html`<div class="t3">${ic("queue", 18)}<span>${st.list}</span></div>` : ""}`
      : html`<div class="t2">${state}</div>`;
    const other = st.active ? "Play something else" : "Play music";
    const tr = !st.active
      ? ""
      : ctl
        ? this._transport(g, "stereo")
        : html`<div class="tr solo"><button type="button" class="pp" data-act="pp" data-g="stereo" aria-label="${st.playing ? "Pause" : "Play"}">${ic(st.playing ? "pause" : "play", 34)}</button></div>`;
    // Turn off: the stereo itself; the TV and its inputs stay in the receiver's window on the house
    const ko = this._b("stoff");
    const off = !st.on
      ? ""
      : compact
        ? html`<button type="button" class="ib flat${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff" aria-label="Turn off ${st.name}">${ic("power")}</button>`
        : html`<button type="button" class="pill${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff">${ic("power", 22)}Turn off</button>`;
    const head = compact
      ? html`<div class="ph">${this._close(true)}<h1>${st.name}</h1>${off}</div>`
      : html`<div class="ph">${this._close(false)}<h2 class="pt">${st.name}</h2><button type="button" class="pill" data-act="else" data-g="stereo">${ic("other", 22)}${other}</button>${off}</div>`;
    const hero = html`<div class="hero">${art}<div class="info"><div class="t1">${st.active ? st.title : "Not playing"}</div>${sub}${whoH}${compact ? "" : tr}</div></div>${compact ? html`${tr}<button type="button" class="full" data-act="else" data-g="stereo">${ic("other", 22)}${other}</button>` : ""}`;
    const vol = st.on
      ? html`<h3 class="sh">Volume</h3><div class="vrows">${this._volRow("r", st.c.entity, "Volume", st.vol, st.muted, compact, "stereo", false)}</div>`
      : "";
    return html`${head}<div class="pb scroll${compact ? " wide" : ""}">${hero}${vol}</div>`;
  }

  _queueHtml(md: MusicModel, compact: boolean): TemplateResult | "" {
    const q = this.q;
    const g = md.groups.find((x) => x.id === q?.coord);
    if (!g || !q) return "";
    const cur = or(g.qpos, 1) - 1;
    const items = q.items;
    const head = html`<div class="ph"><button type="button" class="ib${compact ? " flat" : ""}" data-act="qback" aria-label="Back to Now playing">${ic("back")}</button>
      <div class="sub"><h2 class="ptitle">Queue</h2><small>${plus(g.names)}${g.qsize ? ` · ${String(g.qsize)} songs` : ""}</small></div></div>`;
    if (q.loading && !items.length)
      return html`${head}<div class="pb"><p class="hint">Getting the queue…</p></div>`;
    if (q.error)
      return html`${head}<div class="pb"><p class="hint">Couldn't get the queue.</p><button type="button" class="crumb" data-act="qreload">Try again</button></div>`;
    const from = Math.max(0, cur);
    const to = Math.min(items.length, from + (q.n || 60));
    const rows: TemplateResult[] = [];
    for (let i = from; i < to; i++) {
      const it = items[i] ?? {};
      const now = i === cur;
      const t = nonEmpty(it.media_title) ?? "Song";
      const a = nonEmpty(it.media_artist) ?? "";
      rows.push(html`<div role="listitem" class="qrow${now ? " cur" : ""}" aria-current=${now ? "true" : nothing}><button type="button" class="qmain" data-act="qplay" data-i="${i}" aria-label="${now ? "Now playing" : "Play"}: ${t}">
        <span class="qn">${this.busy?.get(`q:${String(i)}`) ? html`<span class="spin" aria-hidden="true"></span>` : now ? ic("eq", 22) : i + 1}</span><span class="qt"><b>${t}</b><small>${a}${now ? " · now playing" : ""}</small></span></button>
        ${now ? "" : html`<button type="button" class="rm" data-act="qdel" data-i="${i}" aria-label="Take ${t} out of the queue">${ic("close", 22)}</button>`}</div>`);
    }
    const more =
      to < items.length
        ? html`<button type="button" class="crumb" data-act="qmore" style="align-self:center">Show more</button>`
        : "";
    return html`${head}<div class="pb scroll" role="list" style="gap:6px">${rows}${more}</div>`;
  }

  // ---------- Play music ----------

  _newPl(): void {
    const md = this.md;
    if (!md) return;
    const mine = md.people.find((p) => p.user && p.user === this._h?.user?.id);
    let person =
      nonEmpty(store.get("lastPerson")) ?? mine?.person ?? md.people[0]?.person ?? "shared";
    if (!md.people.some((p) => p.person === person) && person !== "shared")
      person = md.people[0]?.person ?? "shared";
    this.pl = {
      from: null,
      g: null,
      rooms: new Set(),
      spk: null,
      last: [],
      target: "sonos",
      person,
      tab: "fav",
      path: [],
      open: {},
    };
    void this._loadFav();
  }

  /** Music plays where the chosen room is: its group's rooms, or the stereo. */
  _syncPl(): void {
    const md = this.md;
    if (!md) return;
    if (!this.pl) this._newPl();
    const pl = this.pl;
    if (!pl) return;
    const g = this.sel === "stereo" ? null : md.unit(this.sel);
    if (this.sel === "stereo") pl.target = "stereo";
    else if (g?.spk) {
      pl.target = "speaker";
      pl.spk = g.id;
    } else {
      pl.target = "sonos";
      pl.rooms = new Set(g ? g.members : []);
    }
    pl.g = this.sel;
    pl.last = [];
    this.stTry = null;
    store.set("lastSel", this.sel === "stereo" ? "stereo" : (g?.members[0] ?? null));
  }

  _playState(md: MusicModel, pl: Plan) {
    const person = md.people.find((p) => p.person === pl.person) ?? null;
    const st = md.stereo;
    // this person's Spotify sees the stereo right now
    const reach = person && st?.ok ? (st.reach[person.person] ?? null) : null;
    if (pl.target === "stereo" && !st) pl.target = "sonos";
    const spks = md.spk.filter((u) => this._maUse(u.id));
    if (pl.target === "speaker" && !spks.length) pl.target = "sonos";
    if (pl.target === "speaker" && !spks.some((u) => u.id === pl.spk)) pl.spk = null;
    // Spotify on Sonos: through Music Assistant when every room chosen (or every room, before any
    // is) has its player, else as a link from one account
    const rs = pl.rooms.size ? [...pl.rooms] : md.rooms.filter((r) => r.ok).map((r) => r.id);
    const viaMa = rs.length > 0 && rs.every((id) => this._maUse(id));
    const spSonos =
      !!person?.spotify && (viaMa || (this.sonosOk && person.person === this.m.link_account));
    const spOk =
      !!person?.spotify &&
      (pl.target === "stereo" ? !!reach : pl.target === "speaker" ? true : spSonos);
    if (pl.target === "stereo" || pl.target === "speaker") pl.tab = "sp";
    else if (pl.tab === "sp" && !spOk) pl.tab = "fav";
    const spLabel = !person?.spotify
      ? null
      : spOk
        ? "Spotify"
        : reach
          ? "Spotify · stereo only"
          : null;
    return { person, reach, spOk, spLabel, spks };
  }

  /** The Sonos favourites, the same in every room, and whose account each plays from. */
  _favs(
    md: MusicModel,
  ): { n: string; p: MusicPerson | null; radio: boolean; img: string | null }[] {
    const any = this.m.rooms
      .map((r) => this._h?.states[r.entity])
      .find((s) => s?.attributes.source_list);
    const names = list(any?.attributes.source_list)
      .filter((n): n is string => typeof n === "string")
      .filter((n) => !["TV", "Line-in"].includes(n));
    return names.map((n) => {
      const o = this.m.favourites[n];
      const p = o && o !== "shared" ? (md.people.find((x) => x.person === o) ?? null) : null;
      return { n, p, radio: !!this.fav.radio[n], img: this.fav.img[n] ?? null };
    });
  }

  _playHtml(md: MusicModel, compact: boolean): TemplateResult | "" {
    const pl = this.pl;
    if (!pl) return "";
    const { person, reach, spOk, spLabel, spks } = this._playState(md, pl);
    const st = md.stereo;
    const head = compact
      ? html`<div class="ph">${pl.from === "now" ? html`<button type="button" class="ib flat" data-act="pback" aria-label="Back to Now playing">${ic("back")}</button>` : html`<button type="button" class="ib flat" data-act="mclose" aria-label="Close">${ic("close")}</button>`}<h1>Play music</h1></div>`
      : html`<div class="ph"><h2 class="ptitle">Play music</h2></div>`;
    // where it plays
    const stLbl = !st
      ? ""
      : !st.ok
        ? "Unavailable"
        : st.tv
          ? "TV is using it"
          : !st.on
            ? "Off"
            : st.playing
              ? "Playing"
              : "";
    const segB = (t: string, inner: unknown): TemplateResult =>
      html`<button type="button" role="radio" aria-checked="${String(pl.target === t)}" class="${pl.target === t ? "on" : ""}" data-act="ptarget" data-t="${t}">${inner}</button>`;
    const seg =
      st || spks.length
        ? html`<div class="seg" role="radiogroup" aria-label="Plays in">${segB("sonos", "Sonos")}${spks.length ? segB("speaker", "Google") : ""}${st ? segB("stereo", html`<span>${st.name}</span>${stLbl && pl.target !== "stereo" ? html`<small>· ${stLbl}</small>` : ""}`) : ""}</div>`
        : "";
    // Google speakers, through Music Assistant: one at a time, as each plays on its own
    const spkChips = html`<div class="chips" role="radiogroup" aria-label="Google speakers">${spks.map(
      (u) => {
        const on = pl.spk === u.id;
        const busy =
          u.active && u.id !== pl.g ? (u.who.p ? `${u.who.p.name} is playing` : "playing") : "";
        const suf = !u.ok ? "unavailable" : busy;
        const glyph = on
          ? ic("check", 20)
          : u.icon
            ? html`<ha-icon icon="${u.icon}"></ha-icon>`
            : ic("speaker", 20);
        return html`<button type="button" role="radio" aria-checked="${String(on)}" class="chip${on ? " on" : ""}" data-act="pspk" data-e="${u.id}" ?disabled=${!u.ok}>${glyph}${u.name}${suf ? html`<span class="c3"> · ${suf}</span>` : ""}</button>`;
      },
    )}</div>`;
    const roomChips = html`<div class="chips" role="group" aria-label="Sonos speakers">${md.rooms.map(
      (r) => {
        const on = pl.rooms.has(r.id);
        const busy =
          r.busy && r.busy.id !== pl.g
            ? r.busy.who.p
              ? `${r.busy.who.p.name} is playing`
              : "playing"
            : "";
        const suf = !r.ok ? "unavailable" : busy;
        const glyph = on
          ? ic("check", 20)
          : r.icon
            ? html`<ha-icon icon="${r.icon}"></ha-icon>`
            : ic("speaker", 20);
        return html`<button type="button" role="checkbox" aria-checked="${String(on)}" class="chip${on ? " on" : ""}" data-act="proom" data-e="${r.id}" ?disabled=${!r.ok}>${glyph}${r.name}${suf ? html`<span class="c3"> · ${suf}</span>` : ""}</button>`;
      },
    )}</div>`;
    // the stereo starts only through a person's Spotify that can see it
    const noReach =
      pl.target === "stereo" && !reach && st
        ? html`<p class="hint">${person?.spotify ? `${poss(person.name)} Spotify can't see ${st.name} right now. Choose it once in the Spotify app on a phone; then it can be started from here.` : `Music on ${st.name} plays through someone's Spotify. Choose a person below.`}</p>`
        : "";
    // Play through, when both may be used: Sonos plays on if Music Assistant stops working one day
    const both =
      this.m.play_through.length > 1 &&
      Object.values(this.m.ma ?? {}).some((x) => this._h?.states[x]);
    const maDown =
      this.via === "assistant" && !Object.keys(this.m.ma ?? {}).some((id) => this._maUse(id));
    const viaB = (v: string, t: string): TemplateResult =>
      html`<button type="button" role="radio" aria-checked="${String(this.via === v)}" class="${this.via === v ? "on" : ""}" data-act="pvia" data-v="${v}">${t}</button>`;
    const through = !both
      ? ""
      : html`<h3 class="h3" id="pvia">Play through</h3><div class="seg" role="radiogroup" aria-labelledby="pvia">${viaB("assistant", "Music Assistant")}${viaB("sonos", "Sonos")}</div>${maDown ? html`<p class="hint">Music Assistant isn't answering. Spotify plays through Sonos meanwhile.</p>` : ""}`;
    const noSp =
      pl.target === "speaker" && !person?.spotify
        ? html`<p class="hint">Music on the Google speakers comes from Spotify. Choose a person with Spotify below.</p>`
        : "";
    const where =
      pl.target === "stereo"
        ? html`${this._stereoState(md)}${noReach}`
        : pl.target === "speaker"
          ? html`${spkChips}${pl.spk ? "" : html`<p class="hint">Pick a Google speaker.</p>`}${noSp}`
          : html`${roomChips}${pl.rooms.size ? "" : html`<p class="hint">Pick one or more speakers.</p>`}`;
    // whose music
    const ppl = md.people.map(
      (p) =>
        html`<button type="button" role="radio" aria-checked="${String(pl.person === p.person)}" class="pchip${pl.person === p.person ? " on" : ""}" data-act="pperson" data-p="${p.person}">${this._av(p)}${p.name}</button>`,
    );
    const favs = this._favs(md);
    const hasShared = favs.some((f) => !f.p);
    if (hasShared)
      ppl.push(
        html`<button type="button" role="radio" aria-checked="${String(pl.person === "shared")}" class="pchip${pl.person === "shared" ? " on" : ""}" data-act="pperson" data-p="shared"><span class="av" aria-hidden="true">${ic("shared", 22)}</span>Shared</button>`,
      );
    const who = html`<div class="chips" role="radiogroup" aria-labelledby="mfrom">${ppl}</div>`;
    // what
    const favDis = pl.target === "stereo" || pl.target === "speaker";
    const tabs =
      noReach || noSp
        ? ""
        : html`<div class="tabs" role="tablist" aria-label="What to play"><button type="button" role="tab" id="tfav" aria-controls="tpan" aria-selected="${String(pl.tab === "fav")}" aria-disabled=${favDis ? "true" : nothing} data-act="ptab" data-t="fav">Sonos favourites${favDis ? " · Sonos only" : ""}</button>
      ${spLabel ? html`<button type="button" role="tab" id="tsp" aria-controls="tpan" aria-selected="${String(pl.tab === "sp")}" aria-disabled=${spOk ? nothing : "true"} data-act="ptab" data-t="sp">${spLabel}</button>` : ""}</div>`;
    const canPlay =
      pl.target === "stereo" ? !!reach : pl.target === "speaker" ? !!pl.spk : pl.rooms.size > 0;
    let panel: TemplateResult | "" = "";
    if (noReach || noSp) panel = "";
    else if (pl.tab === "fav") {
      const mine = favs.filter((f) => (pl.person === "shared" ? !f.p : f.p?.person === pl.person));
      panel = mine.length
        ? html`<div class="grid">${mine.map((f) =>
            this._tile(
              "pfav",
              { n: f.n },
              `fav:${f.n}`,
              this._favNow(md, f.n),
              canPlay,
              f.img,
              f.radio ? "radio" : "tile",
              f.n,
              f.p ? `${poss(f.p.name)} Spotify` : f.radio ? "Radio" : "Shared",
            ),
          )}</div>`
        : html`<p class="note2">${pl.person === "shared" ? "No shared favourites." : `No Sonos favourites for ${person?.name ?? ""}.`}</p>`;
    } else if (person) panel = this._spHtml(md, person, canPlay);
    const whereName =
      pl.target === "stereo"
        ? (st?.name ?? "")
        : pl.target === "speaker"
          ? (this._unitName(md.unit(pl.spk)) ?? "Pick a Google speaker")
          : pl.rooms.size
            ? plus(md.rooms.filter((r) => pl.rooms.has(r.id)).map((r) => r.name))
            : "Pick speakers";
    const whoName =
      pl.person === "shared"
        ? "Shared"
        : person
          ? `${person.name}${person.user && person.user === this._h?.user?.id ? " (you)" : ""}`
          : "";
    const body = compact
      ? html`${this._acc(pl, "where", "speaker", "Plays in", whereName, html`${seg}${where}`)}
         ${this._acc(pl, "who", null, "Music from", whoName, who, person)}${through}`
      : html`<h3 class="h3" id="pin">Plays in</h3>${seg}${where}<h3 class="h3" id="mfrom">Music from</h3>${who}${through}`;
    return html`${head}<div class="pb scroll">${body}${tabs}<div role="tabpanel" id="tpan" aria-labelledby="${pl.tab === "fav" ? "tfav" : "tsp"}">${panel}</div></div>`;
  }

  /** A speaker's name, or a group's rooms; null for none. */
  _unitName(u: Unit | null): string | null {
    if (!u) return null;
    return u.spk ? u.name : null;
  }

  /** Phone: a summary row that opens its choices below it. */
  _acc(
    pl: Plan,
    k: string,
    icn: MusicIcon | null,
    label: string,
    value: string,
    inner: TemplateResult,
    person?: MusicPerson | null,
  ): TemplateResult {
    const open = !!pl.open[k];
    const glyph = icn
      ? ic(icn)
      : person
        ? this._av(person)
        : html`<span class="av" aria-hidden="true">${ic("shared", 22)}</span>`;
    return html`<button type="button" class="srow2" data-act="acc" data-k="${k}" aria-expanded="${String(open)}">${glyph}<span class="st"><small>${label}</small><b>${value}</b></span>${ic("chevron")}</button>${open ? html`<div style="display:flex;flex-direction:column;gap:10px">${inner}</div>` : ""}`;
  }

  _stereoState(md: MusicModel): TemplateResult | "" {
    const st = md.stereo;
    const t = this.stTry;
    if (!st) return "";
    if (t?.phase === "starting")
      return html`<div class="state" role="status"><span class="sic"><span class="spin"></span></span><span><b>${st.name}</b><small>Starting the stereo…</small></span></div>`;
    if (t?.phase === "failed")
      return html`<div class="state" role="alert"><span class="sic err">${ic("alert")}</span><span><b>The stereo didn't start</b><small>Check that it has power.</small></span><button type="button" class="pill" data-act="stretry">Try again</button></div>`;
    if (!st.on) return html`<p class="hint">The stereo is off. It turns on when you play.</p>`;
    if (st.tv)
      return html`<p class="hint">The TV is using the stereo. Its sound stops while music plays.</p>`;
    return "";
  }

  /** The person's Spotify, through Home Assistant's Spotify integration. */
  _spHtml(md: MusicModel, person: MusicPerson, canPlay: boolean): TemplateResult {
    const pl = this.pl;
    if (!pl) return html``;
    const cont =
      pl.target === "stereo"
        ? this._tile(
            "stcont",
            {},
            "stcont",
            null,
            canPlay,
            null,
            "play",
            "Continue on the stereo",
            `What ${person.name} played last`,
          )
        : "";
    const top = pl.path[pl.path.length - 1];
    if (!top)
      return html`<div class="grid">${cont}${SP_CATS.map(
        ([id, n, i]) =>
          html`<button type="button" class="tile" data-act="spcat" data-c="${id}" data-n="${n}"><span class="tart">${ic(isMusicIcon(i) ? i : "tile", 40)}</span><span class="tn">${n}</span><span class="ts">${poss(person.name)} Spotify</span></button>`,
      )}</div>`;
    const c = this.spc[`${person.spotify ?? ""}|${top.id}`];
    const crumb = html`<button type="button" class="crumb" data-act="spback">${ic("chevron", 22)}${pl.path.length > 1 ? (pl.path[pl.path.length - 2]?.n ?? "") : "Spotify"}</button>`;
    if (!c || c.loading)
      return html`${crumb}<p class="hint" style="margin-top:12px">Getting ${top.n}…</p>`;
    if (c.error)
      return html`${crumb}<p class="hint" style="margin-top:12px">Couldn't get ${top.n} from Spotify${c.msg ? `: ${c.msg}` : "."}</p><button type="button" class="crumb" data-act="spretry" style="margin-top:8px">Try again</button>`;
    if (!c.items.length)
      return html`${crumb}<p class="hint" style="margin-top:12px">Nothing here.</p>`;
    // a list of songs, or a playlist or album opened: Play and Shuffle it all, and add it to what plays
    const q = this._qTarget(person);
    const all = this._spSel(person, 0, true, true);
    const stereoNo = pl.target === "stereo" && !all?.ctx && !top.play;
    const k0 = this._b(`spall:${top.id}:0`);
    const k1 = this._b(`spall:${top.id}:1`);
    const kq = this._b(`spq:${top.id}`);
    const dis = canPlay ? nothing : "true";
    const acts =
      all && !stereoNo
        ? html`<div class="spacts"><button type="button" class="pill pri${k0.c}" aria-busy=${k0.busy} data-bk=${k0.bk} data-act="spall" data-s="0" aria-disabled=${dis}>${ic("play", 22)}Play</button>
      <button type="button" class="pill${k1.c}" aria-busy=${k1.busy} data-bk=${k1.bk} data-act="spall" data-s="1" aria-disabled=${dis}>${ic("shuffle", 22)}Shuffle</button>
      ${q ? html`<button type="button" class="pill ico${kq.c}" aria-busy=${kq.busy} data-bk=${kq.bk} data-act="spmore" data-i="-1" aria-label="More for ${top.n}">${ic("dots", 22)}</button>` : ""}</div>`
        : "";
    return html`${crumb}${acts}<div class="grid" style="margin-top:12px">${c.items.map((it, i) => {
      const uri = spUri(it.media_content_id);
      const more = it.can_play
        ? html`<button type="button" class="tmore" data-act="spmore" data-i="${i}" aria-label="More for ${it.title}">${ic("dots", 22)}</button>`
        : "";
      return this._tile(
        "spitem",
        { i },
        `sp:${uri}`,
        it.can_play ? this._spNow(md, uri) : null,
        !it.can_play || canPlay,
        it.thumbnail,
        "tile",
        it.title,
        it.can_expand && !it.can_play ? "Open" : spType(it).replace(/^./, (x) => x.toUpperCase()),
        more,
      );
    })}</div>`;
  }

  /** A tile: its picture, name and line; a spinner while it starts, a mark while it plays. */
  _tile(
    act: string,
    data: { readonly n?: string; readonly i?: number },
    key: string,
    now: { readonly names: readonly string[] } | null,
    ok: boolean,
    img: string | null,
    icon: MusicIcon,
    name: string,
    sub: string,
    more?: TemplateResult | "",
  ): TemplateResult {
    const k = this._b(key);
    const st = k.b
      ? html`<span class="tst" aria-hidden="true"><span class="spin"></span></span>`
      : now
        ? html`<span class="tst on" aria-hidden="true"><span class="teq">${ic("eq", 22)}</span></span>`
        : "";
    const line = k.b ? (k.b.label ?? "Starting…") : now ? `Playing in ${plus(now.names)}` : sub;
    const button = html`<button type="button" class="tile${k.c}${now && !k.b ? " now" : ""}" aria-busy=${k.busy} data-bk=${k.bk} data-act="${act}" data-n=${data.n ?? nothing} data-i=${data.i ?? nothing} aria-disabled=${ok ? nothing : "true"}>
      <span class="tart">${img ? html`<img src="${img}" alt="" loading="lazy">` : ic(icon, 40)}${st}</span><span class="tn">${name}</span><span class="ts">${line}</span></button>`;
    return more ? html`<div class="tw">${button}${more}</div>` : button;
  }

  _gName(id: string): string {
    if (id === "stereo") return this.md?.stereo?.name ?? "the stereo";
    const g = this.md?.unit(id);
    return g ? and(g.names) : "the group";
  }

  // ---------- in progress ----------
  // The control pressed shows that its command is on its way until what it asked for has happened,
  // as a Sonos room or Spotify can take seconds. If nothing happens in time, it goes back and a
  // message says so.

  _pend(
    key: string,
    until: ((md: MusicModel) => unknown) | null,
    {
      want = null,
      ms = 20000,
      fail = null,
      label = null,
    }: { want?: boolean | null; ms?: number; fail?: string | null; label?: string | null } = {},
  ): void {
    (this.busy ??= new Map()).set(key, { t0: Date.now(), until, want, ms, fail, label });
  }

  _unpend(key: string): void {
    if (this.busy?.delete(key)) this.render(true);
  }

  _b(key: string): BusyMark {
    const b = this.busy?.get(key);
    return b
      ? { c: " busy", busy: "true", bk: key, b }
      : { c: "", busy: nothing, bk: nothing, b: null };
  }

  /** What was started here stays the room's "from" while its queue is the one it got then. */
  _ctxCheck(md: MusicModel): void {
    let ch = false;
    for (const [c, v] of Object.entries(this.ctx)) {
      const g = md.unit(c);
      const held = v.key !== undefined && !!this.busy?.has(v.key);
      if (!g?.listed) {
        if (!held) {
          Reflect.deleteProperty(this.ctx, c);
          ch = true;
        }
        continue;
      }
      if (v.ma) {
        // through Music Assistant: while it plays its queue there
        if (!g.ma && !held) {
          Reflect.deleteProperty(this.ctx, c);
          ch = true;
        }
        continue;
      }
      if (v.qs === null) {
        if (!held && g.playing) {
          v.qs = g.qsize ?? -1;
          ch = true;
        }
      } else if ((g.qsize ?? -1) !== v.qs) {
        Reflect.deleteProperty(this.ctx, c);
        ch = true;
      }
    }
    if (ch) store.set("ctx", this.ctx);
  }

  _settle(md: MusicModel): void {
    const busy = this.busy;
    if (!busy) return;
    for (const [k, b] of busy) {
      let done: boolean;
      try {
        done = !!b.until?.(md);
      } catch {
        done = true;
      }
      if (done) busy.delete(k);
      else if (Date.now() - b.t0 > b.ms) {
        busy.delete(k);
        if (b.fail) this._snack(b.fail, "", null, 8000);
      }
    }
  }

  _snapG(
    coord: string,
    ma?: string | null,
  ): Snap & { ma: (Snap & { id: string }) | null; t: number } {
    const one = (id: string): Snap => {
      const s = this._h?.states[id];
      const a: Yaml = s?.attributes ?? {};
      return { title: a.media_title, cid: a.media_content_id, playing: s?.state === "playing" };
    };
    return { ...one(coord), ma: ma ? { id: ma, ...one(ma) } : null, t: Date.now() };
  }

  /** The room plays something new, or it was not playing, or a few seconds went by. */
  _isStarted(coord: string, before: ReturnType<MusicPage["_snapG"]>): boolean {
    const t = (id: string, b: Snap): boolean => {
      const s = this._h?.states[id];
      if (s?.state !== "playing") return false;
      const a = s.attributes;
      return (
        a.media_content_id !== b.cid ||
        a.media_title !== b.title ||
        !b.playing ||
        Date.now() - before.t > 6000
      );
    };
    // through Music Assistant: its player says
    return before.ma
      ? t(before.ma.id, before.ma) &&
          this._h?.states[before.ma.id]?.attributes.app_id === "music_assistant"
      : t(coord, before);
  }

  /** Music on its way to this room or the stereo: its name. */
  _startingIn(id: string): string | null {
    if (id === "stereo" && this.stTry?.phase === "starting")
      return this.started?.coord === "stereo" ? or(this.started.what, "music") : "music";
    const s = this.started;
    return s?.coord === id && this.busy?.has(s.key) ? or(s.what, "music") : null;
  }

  /** A favourite that plays now: what Sonos says (its playlist or radio), or what started here. */
  _favNow(md: MusicModel, name: string): Group | null {
    return (
      md.listed.find(
        (g) =>
          g.playing &&
          ([g.st?.attributes.media_playlist, g.st?.attributes.media_channel].includes(name) ||
            (this.started?.key === `fav:${name}` && this.started.coord === g.id)),
      ) ?? null
    );
  }

  _spNow(md: MusicModel, uri: string): { readonly names: readonly string[] } | null {
    const st = this.started;
    if (st?.key !== `sp:${uri}`) return null;
    if (st.coord === "stereo") return md.stereo?.playing ? { names: [md.stereo.name] } : null;
    const g = md.unit(st.coord);
    return g?.playing ? g : null;
  }

  // ---------- live position ----------

  _positions(): void {
    const md = this.md;
    if (!md) return;
    for (const r of this.el.querySelectorAll<HTMLInputElement>("input[data-seek]")) {
      const g = md.unit(r.dataset.seek);
      if (!g || this.seeking === g.id) continue;
      let p = g.pos ?? 0;
      if (g.playing && g.posAt) p += (Date.now() - g.posAt) / 1000;
      p = Math.min(p, g.dur);
      r.value = String(Math.round(p));
      r.style.setProperty("--v", `${String((p / g.dur) * 100)}%`);
      r.setAttribute("aria-valuetext", `${mmss(p)} of ${mmss(g.dur)}`);
      const t = this.el.querySelector(`[data-cur="${CSS.escape(g.id)}"]`);
      if (t) t.textContent = mmss(p);
    }
  }

  _tick(): void {
    const md = this.md;
    if (!this.on || !md) return;
    this._positions();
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

  // ---------- input ----------

  _range(r: EventTarget | null, done: boolean): void {
    if (!(r instanceof HTMLInputElement) || r.type !== "range") return;
    const d = r.dataset;
    const v = +r.value;
    const max = +r.max || 100;
    r.style.setProperty("--v", `${String((v / max) * 100)}%`);
    if (d.seek) {
      this.seeking = done ? null : d.seek;
      const t = this.el.querySelector(`[data-cur="${CSS.escape(d.seek)}"]`);
      if (t) t.textContent = mmss(v);
      if (done)
        void this._call("media_player", "media_seek", {
          entity_id: this.md?.unit(d.seek)?.ctl ?? d.seek,
          seek_position: v,
        });
      return;
    }
    const key = d.vol ?? d.gvol;
    if (!key) return;
    this.drag = done ? null : key;
    for (const pct of this.el.querySelectorAll(`[data-pct="${CSS.escape(key)}"]`))
      pct.textContent = `${String(v)}%`;
    // a tap sends input and change with the same value: send it once
    if (done || Date.now() - this.vt > 300) {
      this.vt = Date.now();
      const sent = (this.sent ??= {});
      const same = sent[key] === v;
      sent[key] = v;
      if (done) Reflect.deleteProperty(sent, key);
      if (!(done && same)) {
        if (d.vol) void this._vol(key, v / 100);
        else this._gvol(key, v / 100);
      }
    }
    if (done)
      setTimeout(() => {
        this.render();
      }, 400);
  }

  _vol(id: string, v: number): Promise<boolean> {
    return this._call("media_player", "volume_set", {
      entity_id: id,
      volume_level: Math.max(0, Math.min(1, v)),
    });
  }

  /** The group's volume: every room moves by the same share, so their balance stays. */
  _gvol(gid: string, target: number): void {
    const g = this.md?.groups.find((x) => x.id === gid);
    if (!g) return;
    const vols = g.members.map((id) => num(this._h?.states[id]?.attributes.volume_level) ?? 0);
    const avg = vols.reduce((a, b) => a + b, 0) / (vols.length || 1);
    g.members.forEach((id, i) => {
      void this._vol(id, avg > 0.01 ? ((vols[i] ?? 0) * target) / avg : target);
    });
  }

  // ---------- actions ----------

  /** What a tap on a control with `data-act` does. */
  _act(a: string, d: DOMStringMap): void {
    const md = this.md;
    const h = this._h;
    if (!md || !h) return;
    const g = (id: string | undefined): Unit | null => (id === "stereo" ? null : md.unit(id));
    const A = (id: string | null | undefined): Yaml =>
      (id ? h.states[id]?.attributes : undefined) ?? {};
    const pl = this.pl;
    switch (a) {
      case "home":
        this._home();
        return;
      case "play-new":
        this._syncPl();
        if (this.pl) this.pl.from = "bar";
        this.mopen = true;
        this.layer = null;
        void this._loadFav();
        this.focusTo = "#mlayer .ph button";
        this.render(true);
        return;
      case "stop-all":
        this._stopAll();
        return;
      case "info":
        this.card.dispatchEvent(
          new CustomEvent("hass-more-info", {
            detail: { entityId: d.e },
            bubbles: true,
            composed: true,
          }),
        );
        return;
      case "stop-spk": {
        const e = d.e ?? "";
        const k = `spk:${e}`;
        this._pend(k, (m) => !m.speakers.some((x) => x.id === e), { ms: 15000 });
        this.render(true);
        void this._call("media_player", "media_stop", { entity_id: e }).then((y) => {
          if (!y) this._unpend(k);
        });
        return;
      }
      case "sel": {
        // the bar and Music follow the room chosen; a phone opens it: Now playing, or Music
        this.sel = d.g ?? null;
        this.selAt = Date.now();
        this.selRooms = null;
        this._syncPl();
        if (this.compact) {
          const live = d.g === "stereo" ? md.stereo?.active : md.unit(d.g)?.listed;
          if (live) {
            this.layer = "now";
            this.focusTo = "#layer .npc";
          } else {
            if (this.pl) this.pl.from = "bar";
            this.mopen = true;
            void this._loadFav();
            this.focusTo = "#mlayer .ph button";
          }
        }
        this.render(true);
        return;
      }
      case "np": {
        const open = this.compact ? !this.layer : !this.sheet;
        if (this.compact) this.layer = open ? "now" : null;
        else this.sheet = open ? "now" : null;
        this.focusTo = open ? (this.compact ? "#layer .npc" : "#sheet .npc") : "#np .npx";
        this.render(true);
        return;
      }
      case "npclose":
        if (this.compact) this.layer = null;
        else this.sheet = null;
        this.focusTo = "#np .npx";
        this.render(true);
        return;
      case "mclose":
        this.mopen = false;
        this.render(true);
        return;
      case "pp": {
        const prev = this.busy?.get(`pp:${d.g ?? ""}`);
        // a second tap right after the first: it is on its way
        if (prev && Date.now() - prev.t0 < 2000) return;
        if (d.g === "stereo") {
          const st = md.stereo;
          if (!st) return;
          const want = !st.playing;
          const k = "pp:stereo";
          this._pend(k, (m) => m.stereo?.playing === want, {
            want,
            fail: `${st.name} didn't ${want ? "start" : "pause"}. Try again.`,
          });
          this.render(true);
          void (
            st.sp
              ? this._call("media_player", "media_play_pause", { entity_id: st.sp })
              : this._call("media_player", st.playing ? "media_pause" : "media_play", {
                  entity_id: st.c.entity,
                })
          ).then((y) => {
            if (!y) this._unpend(k);
          });
          return;
        }
        const x = g(d.g);
        if (!x) return;
        const want = !x.playing;
        const first = x.members[0] ?? x.id;
        const k = `pp:${x.id}`;
        this._pend(k, (m) => m.groupOf[first]?.playing === want, {
          want,
          fail: `${and(x.names)} didn't ${want ? "start" : "pause"}. Try again.`,
        });
        this.render(true);
        void this._call(
          "media_player",
          "media_play_pause",
          { entity_id: x.ctl },
          and(x.names),
        ).then((y) => {
          if (!y) this._unpend(k);
        });
        return;
      }
      case "prev":
      case "next": {
        // done when the song changes; previous may only start the song again: its position is new then
        const st = d.g === "stereo";
        const x = st ? null : g(d.g);
        const first = x?.members[0];
        const k = `${a}:${d.g ?? ""}`;
        const spId = md.stereo?.sp;
        const now = (m: MusicModel): { title?: string; posAt?: number | null } =>
          (st ? m.stereo : first ? m.groupOf[first] : undefined) ?? {};
        const b0 = now(md);
        const t0 = b0.title;
        const p0 = st ? A(spId).media_position_updated_at : b0.posAt;
        this._pend(
          k,
          (m) => {
            const y = now(m);
            return y.title !== t0 || (st ? A(spId).media_position_updated_at : y.posAt) !== p0;
          },
          { ms: 10000 },
        );
        this.render(true);
        void this._call(
          "media_player",
          a === "prev" ? "media_previous_track" : "media_next_track",
          { entity_id: st ? spId : x?.ctl },
        ).then((y) => {
          if (!y) this._unpend(k);
        });
        return;
      }
      case "shuffle": {
        const id = d.g === "stereo" ? md.stereo?.sp : g(d.g)?.ctl;
        const was = !!A(id).shuffle;
        const k = `shuffle:${d.g ?? ""}`;
        this._pend(k, () => !!A(id).shuffle !== was, { ms: 8000 });
        this.render(true);
        void this._call("media_player", "shuffle_set", { entity_id: id, shuffle: !was }).then(
          (y) => {
            if (!y) this._unpend(k);
          },
        );
        return;
      }
      case "repeat": {
        const id = d.g === "stereo" ? md.stereo?.sp : g(d.g)?.ctl;
        const r = nonEmpty(A(id).repeat) ?? "off";
        const k = `repeat:${d.g ?? ""}`;
        this._pend(k, () => (nonEmpty(A(id).repeat) ?? "off") !== r, { ms: 8000 });
        this.render(true);
        const nextRepeat = r === "off" ? "all" : r === "all" ? "one" : "off";
        void this._call("media_player", "repeat_set", { entity_id: id, repeat: nextRepeat }).then(
          (y) => {
            if (!y) this._unpend(k);
          },
        );
        return;
      }
      case "mute":
        void this._call("media_player", "volume_mute", {
          entity_id: d.e,
          is_volume_muted: !A(d.e).is_volume_muted,
        });
        return;
      case "vdn":
      case "vup":
        void this._vol(d.e ?? "", (num(A(d.e).volume_level) ?? 0) + (a === "vup" ? 0.02 : -0.02));
        return;
      case "gmute": {
        const x = g(d.e);
        if (!x) return;
        const all = x.members.every((id) => !!A(id).is_volume_muted);
        x.members.forEach((id) => {
          void this._call("media_player", "volume_mute", { entity_id: id, is_volume_muted: !all });
        });
        return;
      }
      case "gvdn":
      case "gvup": {
        const x = g(d.e);
        if (!x) return;
        const vols = x.members.map((id) => num(A(id).volume_level) ?? 0);
        this._gvol(
          x.id,
          vols.reduce((p, c) => p + c, 0) / vols.length + (a === "gvup" ? 0.02 : -0.02),
        );
        return;
      }
      case "remove":
        this._remove(d.e ?? "", d.g ?? "");
        return;
      case "roommenu":
        void this._dialog({
          title: md.rooms.find((r) => r.id === d.e)?.name ?? "",
          ok: "Take out of the group",
          cancel: "Cancel",
          text: "Its music stops. You can undo it right after.",
        }).then((y) => {
          if (y) this._remove(d.e ?? "", d.g ?? "");
        });
        return;
      case "add":
        void this._add(d.e ?? "", d.g ?? "");
        return;
      case "else":
        // Music, for this room
        this._syncPl();
        if (this.compact) {
          if (this.pl) this.pl.from = "now";
          this.layer = null;
          this.mopen = true;
          void this._loadFav();
        } else {
          this.sheet = null;
          this.focusTo = "#music .ph h2";
        }
        this.render(true);
        return;
      case "queue":
        this.q = { coord: g(d.g)?.coord, items: [], loading: true, n: 60 };
        void this._loadQueue();
        if (this.compact) this.layer = "queue";
        else this.sheet = "queue";
        this.render(true);
        return;
      case "qback":
        if (this.compact) this.layer = "now";
        else this.sheet = "now";
        this.render(true);
        return;
      case "qreload":
        if (this.q) {
          this.q.error = false;
          this.q.loading = true;
        }
        void this._loadQueue();
        this.render(true);
        return;
      case "qmore":
        if (this.q) this.q.n = (this.q.n || 60) + 60;
        this.render(true);
        return;
      case "qplay": {
        const c = this.q?.coord;
        const i = Number(d.i);
        const k = `q:${d.i ?? ""}`;
        this._pend(k, (m) => m.groups.find((x) => x.coord === c)?.qpos === i + 1, { ms: 10000 });
        this.render(true);
        void this._call("sonos", "play_queue", { entity_id: c, queue_position: i }).then((y) => {
          if (!y) {
            this._unpend(k);
            return;
          }
          setTimeout(() => void this._loadQueue(), 800);
        });
        return;
      }
      case "qdel": {
        const q = this.q;
        const i = Number(d.i);
        void this._call("sonos", "remove_from_queue", {
          entity_id: q?.coord,
          queue_position: i,
        }).then((y) => {
          if (!y || !q) return;
          q.items.splice(i, 1);
          this.render(true);
          setTimeout(() => void this._loadQueue(), 1200);
        });
        return;
      }
      case "sleep":
        this._sleep(g(d.g));
        return;
      case "clear":
        void this._clear(g(d.g));
        return;
      case "pback":
        this.mopen = false;
        this.layer = "now";
        this.render(true);
        return;
      case "ptarget":
        if (!pl) return;
        this.fresh = true;
        pl.target = d.t ?? "";
        this.stTry = null;
        if (d.t === "speaker" && !pl.spk) pl.spk = md.unit(this.sel)?.spk ? this.sel : null;
        this.render(true);
        return;
      case "pspk":
        if (pl) pl.spk = d.e ?? null;
        this.render(true);
        return;
      case "pvia":
        store.set("via", d.v);
        this.fresh = true;
        this.render(true);
        return;
      case "proom": {
        if (!pl) return;
        const e = d.e ?? "";
        if (pl.rooms.has(e)) pl.rooms.delete(e);
        else pl.rooms.add(e);
        pl.last = [];
        this.render(true);
        return;
      }
      case "pperson":
        if (!pl) return;
        this.fresh = true;
        pl.person = d.p ?? "";
        pl.path = [];
        store.set("lastPerson", d.p);
        this.render(true);
        return;
      case "ptab":
        if (!pl) return;
        this.fresh = true;
        pl.tab = d.t ?? "";
        pl.path = [];
        this.render(true);
        return;
      case "acc":
        if (!pl) return;
        pl.open[d.k ?? ""] = !pl.open[d.k ?? ""];
        this.render(true);
        return;
      case "pfav":
        void this._startFav(d.n ?? "");
        return;
      case "spcat":
        if (!pl) return;
        this.fresh = true;
        pl.path = [{ id: d.c ?? "", type: `spotify://${d.c ?? ""}`, n: d.n ?? "" }];
        void this._loadSp();
        this.render(true);
        return;
      case "spback":
        this.fresh = true;
        pl?.path.pop();
        this.render(true);
        return;
      case "spretry": {
        const person = md.people.find((p) => p.person === pl?.person);
        const top = pl?.path[pl.path.length - 1];
        if (person && top) Reflect.deleteProperty(this.spc, `${person.spotify ?? ""}|${top.id}`);
        void this._loadSp();
        this.render(true);
        return;
      }
      case "spitem":
        void this._spItem(Number(d.i));
        return;
      case "spall":
        void this._spAll(d.s === "1");
        return;
      case "spmore":
        void this._spMenu(Number(d.i));
        return;
      case "stretry":
        void this.stTry?.run();
        return;
      case "stoff": {
        // the person's Spotify pauses first, or it keeps playing to a receiver that is off
        const st = md.stereo;
        if (!st) return;
        const sp = st.sp && h.states[st.sp]?.state === "playing" ? st.sp : null;
        this._pend("stoff", (m) => !m.stereo?.on, {
          ms: 25000,
          fail: `${st.name} didn't turn off. Try again.`,
        });
        this.render(true);
        void (
          sp ? this._call("media_player", "media_pause", { entity_id: sp }) : Promise.resolve(true)
        )
          .then(() => this._call("media_player", "turn_off", { entity_id: st.c.entity }, st.name))
          .then((y) => {
            if (y) this._snack(`Turning off ${st.name}…`, "", null, 5000);
            else this._unpend("stoff");
          });
        return;
      }
      case "stcont": {
        const person = md.people.find((p) => p.person === pl?.person);
        if (person) void this._startStereo(person, null, null, null, "stcont");
        return;
      }
      default:
        return;
    }
  }

  /** Calls a service: true when Home Assistant took it; else the snackbar says so, with Try again. */
  _call(domain: string, service: string, data: Yaml, what?: string): Promise<boolean> {
    const h = this._h;
    if (!h || data.entity_id === undefined || data.entity_id === null)
      return Promise.resolve(false);
    return Promise.resolve()
      .then(() => h.callService(domain, service, data, undefined, false))
      .then(
        () => true,
        (e: unknown) => {
          const msg = errText(e);
          const name = what ?? this._name(data.entity_id);
          const retry = (): void => {
            void this._call(domain, service, data, what);
          };
          console.warn(`house-view-card music: ${domain}.${service} failed`, data, e);
          this._snack(
            /unavailable|timed? ?out|timeout|connect|refused|unreachable/i.test(msg) || !msg
              ? `Couldn't reach ${name}. Check that it has power.`
              : `${name}: ${(msg.split("\n")[0] ?? "").slice(0, 120)}`,
            "Try again",
            retry,
            10000,
          );
          return false;
        },
      );
  }

  /** A step that may fail without a word. */
  _quiet(domain: string, service: string, data: Yaml): Promise<boolean> {
    const h = this._h;
    return Promise.resolve()
      .then(() => h?.callService(domain, service, data, undefined, false))
      .then(
        () => true,
        () => false,
      );
  }

  _name(id: unknown): string {
    const ids = list(id).map(text);
    return and(
      ids.map(
        (x) =>
          this.md?.rooms.find((r) => r.id === x)?.name ??
          nonEmpty(this.m.speakers.find((s) => s.entity === x)?.name) ??
          nonEmpty(this._h?.states[x]?.attributes.friendly_name) ??
          x,
      ),
    );
  }

  _snack(message: string, action: string, fn: (() => void) | null, ms = 8000): void {
    const s = this.$("#snack");
    const b = s.querySelector("button");
    const span = s.querySelector("span");
    clearTimeout(this.snT);
    if (span) span.textContent = message;
    if (b) {
      b.textContent = action;
      b.hidden = !action;
      b.onclick = () => {
        s.hidden = true;
        fn?.();
      };
    }
    s.hidden = false;
    this.snT = setTimeout(() => {
      s.hidden = true;
    }, ms);
  }

  _dialog({
    title,
    text: body,
    ok,
    cancel = "Cancel",
    sub,
  }: {
    title: string;
    text?: string;
    ok: string;
    cancel?: string;
    sub?: string;
  }): Promise<boolean> {
    const sc = this.$("#scrim");
    return new Promise((res) => {
      sc.replaceChildren(
        ...drawn(html`<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlt" aria-describedby="dld"><h2 id="dlt">${title}</h2>${sub ? html`<span class="dsub">${sub}</span>` : ""}${body ? html`<p id="dld">${body}</p>` : ""}
        <div class="acts"><button type="button" class="dbtn" data-r="0">${cancel}</button><button type="button" class="dbtn pri" data-r="1">${ok}</button></div></div>`)
          .childNodes,
      );
      sc.hidden = false;
      const done = (v: boolean): void => {
        sc.hidden = true;
        sc.replaceChildren();
        sc.onclick = null;
        res(v);
      };
      sc.onclick = (e) => {
        const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-r]") : null;
        if (b) done(b.dataset.r === "1");
        else if (e.target === sc) done(false);
      };
      sc.querySelector<HTMLElement>(".pri")?.focus();
    });
  }

  /** An action sheet: resolves to the chosen option's key, or null. */
  _menu(title: string, sub: string, opts: readonly MenuOption[]): Promise<string | null> {
    const sc = this.$("#scrim");
    return new Promise((res) => {
      sc.replaceChildren(
        ...drawn(html`<div class="dlg msheet" role="dialog" aria-modal="true" aria-labelledby="dlt"><h2 id="dlt">${title}</h2>${sub ? html`<span class="dsub">${sub}</span>` : ""}
        ${opts.map((o) => html`<button type="button" class="mopt" data-r="${o.k}">${ic(o.i, 24)}<span>${o.n}</span></button>`)}<div class="acts"><button type="button" class="dbtn" data-r="">Cancel</button></div></div>`)
          .childNodes,
      );
      sc.hidden = false;
      const done = (v: string | null | undefined): void => {
        sc.hidden = true;
        sc.replaceChildren();
        sc.onclick = null;
        res(or(v, null));
      };
      sc.onclick = (e) => {
        const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-r]") : null;
        if (b) done(b.dataset.r);
        else if (e.target === sc) done(null);
      };
      sc.querySelector<HTMLElement>(".mopt")?.focus();
    });
  }

  _stopAll(): void {
    const md = this.md;
    if (!md) return;
    const on = (k: string): boolean => this.m.stop_all.includes(k);
    this._pend(
      "stopall",
      (m) =>
        !(on("rooms") && m.groups.some((g) => g.playing)) &&
        !(on("speakers") && m.speakers.length) &&
        !(on("stereo") && m.stereo?.playing),
      { ms: 15000 },
    );
    this.render(true);
    const gs = on("rooms") ? md.groups.filter((g) => g.playing) : [];
    const sp = on("speakers") ? md.speakers : [];
    // a room pauses, so it can be resumed; a speaker stops
    for (const g of gs)
      void this._call("media_player", "media_pause", { entity_id: g.ctl }, and(g.names));
    for (const x of sp) void this._call("media_player", "media_stop", { entity_id: x.ctl });
    const st = on("stereo") && md.stereo?.playing ? md.stereo : null;
    if (st)
      void this._call("media_player", st.sp ? "media_pause" : "media_stop", {
        entity_id: st.sp ?? st.c.entity,
      });
    const n = gs.reduce((a, g) => a + g.members.length, 0);
    const parts: string[] = [];
    if (n) parts.push(`Paused ${String(n)} room${n > 1 ? "s" : ""}`);
    if (sp.length) parts.push(`Stopped ${and(sp.map((x) => x.name))}`);
    if (st) parts.push(`Paused ${st.name}`);
    if (parts.length)
      this._snack(
        parts.join(" · "),
        n ? `Resume ${String(n)} room${n > 1 ? "s" : ""}` : "",
        () => {
          gs.forEach((g) => {
            void this._call("media_player", "media_play", { entity_id: g.ctl }, and(g.names));
          });
        },
        10000,
      );
  }

  _busyText(rs: readonly { readonly name: string; readonly busy: Unit | null }[]): {
    title: string;
    text: string;
  } {
    const ws = [...new Set(rs.map((r) => r.busy?.who.p?.name).filter((x): x is string => !!x))];
    const titles = [...new Set(rs.map((r) => r.busy?.title).filter((x): x is string => !!x))];
    return {
      title: `Take ${and(rs.map((r) => r.name))}${ws.length ? ` from ${and(ws)}` : ""}?`,
      text: titles.length ? `${and(titles)} stops playing there.` : "What plays there stops.",
    };
  }

  async _add(id: string, gid: string): Promise<void> {
    const md = this.md;
    const r = md?.rooms.find((x) => x.id === id);
    const g = md?.groups.find((x) => x.id === gid);
    if (!r || !g) return;
    if (r.busy && r.busy.id !== g.id) {
      const t = this._busyText([r]);
      if (
        !(await this._dialog({
          title: t.title,
          text: `${t.text} ${r.name} joins ${and(g.names)}.`,
          ok: `Take ${r.name}`,
        }))
      )
        return;
    }
    const k = `add:${id}`;
    this._pend(k, (m) => m.groupOf[id]?.coord === g.coord, {
      ms: 15000,
      fail: `${r.name} didn't join. Try again.`,
    });
    this.render(true);
    void this._call(
      "media_player",
      "join",
      { entity_id: g.coord, group_members: [id] },
      r.name,
    ).then((y) => {
      if (!y) this._unpend(k);
    });
  }

  _remove(id: string, gid: string): void {
    const md = this.md;
    const g = md?.groups.find((x) => x.id === gid);
    const r = md?.rooms.find((x) => x.id === id);
    if (!g || !r) return;
    const rest = g.members.filter((x) => x !== id);
    const k = `rm:${id}`;
    this._pend(k, (m) => !m.groupOf[g.coord]?.members.includes(id), { ms: 15000 });
    this.render(true);
    void this._call("media_player", "unjoin", { entity_id: id }, r.name).then((y) => {
      if (!y) {
        this._unpend(k);
        return;
      }
      this._snack(
        `${r.name} stopped and left the group`,
        "Undo",
        () => {
          const back = rest.map((x) => this.md?.groupOf[x]).find(Boolean);
          if (back)
            void this._call(
              "media_player",
              "join",
              { entity_id: back.coord, group_members: [id] },
              r.name,
            );
        },
        10000,
      );
    });
  }

  /**
   * Clear, without a question: stops the room and empties its Sonos queue, so nothing is ready
   * there. Music that is not in the queue (Spotify Connect from a phone, radio) Sonos keeps after a
   * stop; the message says where to end it then.
   */
  async _clear(g: Unit | null): Promise<void> {
    if (!g) return;
    const n = and(g.names);
    const k = `clear:${g.coord}`;
    const c = g.coord;
    const first = g.members[0] ?? c;
    const tail = g.connect
      ? ` Sonos still holds the Spotify session: end it in ${g.who.p ? `${poss(g.who.p.name)} Spotify app` : "the Spotify app that started it"}.`
      : g.radio
        ? " Sonos still holds the radio station."
        : "";
    this._pend(k, (m) => !m.groupOf[first]?.listed, {
      ms: 15000,
      fail: `${n} still has ${g.title || "music"} ready.${tail}`,
    });
    this.render(true);
    if (g.ma) {
      // Music Assistant's queue there first, or it goes on with it
      if (!(await this._call("media_player", "media_stop", { entity_id: g.ma }, n))) {
        this._unpend(k);
        return;
      }
      await this._call("media_player", "clear_playlist", { entity_id: g.ma }, n);
    }
    // a speaker that is Music Assistant's player is stopped already
    if (g.ma !== c && !(await this._call("media_player", "media_stop", { entity_id: c }, n))) {
      this._unpend(k);
      return;
    }
    if (!g.spk && !(await this._call("media_player", "clear_playlist", { entity_id: c }, n))) {
      this._unpend(k);
      return;
    }
    Reflect.deleteProperty(this.ctx, c);
    store.set("ctx", this.ctx);
  }

  _sleep(g: Unit | null): void {
    if (!g) return;
    const all = storedSleep();
    const end = this._sleepEnd(g.coord);
    const mins = this.m.sleep_minutes;
    const lbl = (m: number): string => (m % 60 ? `${String(m)} min` : `${String(m / 60)} h`);
    const sc = this.$("#scrim");
    let pick = end ? Math.round((end - Date.now()) / 60000) : 0;
    const draw = (): void => {
      const cur = (m: number): boolean => (m === 0 ? !end && !pick : pick === m);
      const status = pick
        ? `Music stops at ${this._hhmm(Date.now() + pick * 60000)}`
        : end
          ? `Music stops at ${this._hhmm(end)}`
          : "No sleep timer";
      sc.replaceChildren(
        ...drawn(html`<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="slt"><h2 id="slt">Sleep timer</h2><span class="dsub">${plus(g.names)}</span>
        <div class="chips" role="radiogroup" aria-labelledby="slt"><button type="button" role="radio" aria-checked="${String(cur(0))}" class="chip nob${cur(0) ? " on" : ""}" data-m="0">Off</button>${mins.map((m) => html`<button type="button" role="radio" aria-checked="${String(cur(m))}" class="chip nob${cur(m) ? " on" : ""}" data-m="${m}">${lbl(m)}</button>`)}</div>
        <div class="acts"><span class="st" role="status">${status}</span><button type="button" class="dbtn pri" data-done="1">Done</button></div></div>`)
          .childNodes,
      );
    };
    draw();
    sc.hidden = false;
    sc.onclick = (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const c = t?.closest<HTMLElement>("[data-m]");
      if (c) {
        const m = Number(c.dataset.m);
        pick = m;
        if (m) {
          void this._call(
            "sonos",
            "set_sleep_timer",
            { entity_id: g.coord, sleep_time: m * 60 },
            and(g.names),
          );
          all[g.coord] = Date.now() + m * 60000;
        } else {
          void this._call("sonos", "clear_sleep_timer", { entity_id: g.coord }, and(g.names));
          Reflect.deleteProperty(all, g.coord);
        }
        store.set("sleep", all);
        draw();
        return;
      }
      if (t?.closest("[data-done]") || e.target === sc) {
        sc.hidden = true;
        sc.replaceChildren();
        sc.onclick = null;
        this.render(true);
      }
    };
  }

  // ---------- starting music ----------

  /** The chosen rooms become one group: a coordinator already there stays, the rest join, others go. */
  async _rooms(): Promise<string | null> {
    const md = this.md;
    const pl = this.pl;
    if (!md || !pl) return null;
    const want = [...pl.rooms].filter((id) => md.rooms.some((r) => r.id === id && r.ok));
    if (!want.length) return null;
    const busy = md.rooms.filter((r) => want.includes(r.id) && r.busy && r.busy.id !== pl.g);
    if (busy.length) {
      const t = this._busyText(busy);
      if (
        !(await this._dialog({
          title: t.title,
          text: t.text,
          ok: `Take ${busy.length > 1 ? "them" : (busy[0]?.name ?? "")}`,
        }))
      )
        return null;
    }
    const inWant = (g: Unit): number => g.members.filter((x) => want.includes(x)).length;
    const coord =
      want
        .map((id) => md.groupOf[id])
        .filter((g): g is Unit => !!g && want.includes(g.coord))
        .sort((a, b) => inWant(b) - inWant(a))[0]?.coord ??
      want[0] ??
      "";
    const cur = md.groupOf[coord]?.members ?? [coord];
    for (const id of cur)
      if (
        id !== coord &&
        !want.includes(id) &&
        !(await this._call("media_player", "unjoin", { entity_id: id }))
      )
        return null;
    const add = want.filter((id) => id !== coord && !cur.includes(id));
    if (
      add.length &&
      !(await this._call("media_player", "join", { entity_id: coord, group_members: add }))
    )
      return null;
    store.set("lastRooms", want);
    return coord;
  }

  /** The page works with where music starts now; you stay where you are, a message says what starts where. */
  _started(
    coord: string,
    what: string | null | undefined,
    key?: string | null,
    ma?: boolean,
  ): void {
    const md = this.md;
    const pl = this.pl;
    if (!md || !pl) return;
    const u = coord === "stereo" ? null : md.unit(coord);
    const spk = !!u?.spk;
    const names =
      coord === "stereo"
        ? [md.stereo?.name ?? ""]
        : u?.spk
          ? [u.name]
          : [...pl.rooms]
              .map((id) => md.rooms.find((r) => r.id === id)?.name)
              .filter((x): x is string => !!x);
    this.sel = coord;
    this.selAt = Date.now();
    this.selRooms = null;
    pl.g = coord;
    if (key) this.started = { key, coord, what };
    if (what && coord !== "stereo") {
      this.ctx[coord] = {
        n: what,
        key: key ?? undefined,
        qs: null,
        ...(ma ? { ma: true, p: pl.person } : {}),
      };
      store.set("ctx", this.ctx);
    }
    store.set("lastSel", coord === "stereo" ? "stereo" : spk ? coord : ([...pl.rooms][0] ?? coord));
    this.render(true);
    if (what && coord !== "stereo")
      this._snack(`Starting ${what} in ${and(names)}…`, "", null, 6000);
  }

  async _startFav(name: string): Promise<void> {
    const k = `fav:${name}`;
    // the tile shows it at once, as a question may come first
    this._pend(k, () => false, { ms: 60000 });
    this.render(true);
    const coord = await this._rooms();
    if (!coord) {
      this._unpend(k);
      return;
    }
    const before = this._snapG(coord);
    this._pend(k, () => this._isStarted(coord, before), {
      ms: 30000,
      fail: `${name} didn't start. Try again.`,
    });
    this._started(coord, name, k);
    if (
      !(await this._call("media_player", "select_source", { entity_id: coord, source: name }, name))
    )
      this._unpend(k);
  }

  _spPerson(): MusicPerson | undefined {
    return this.md?.people.find((p) => p.person === this.pl?.person);
  }

  _spTop(): SpPath | undefined {
    const pl = this.pl;
    return pl ? pl.path[pl.path.length - 1] : undefined;
  }

  /**
   * What a tap, Play or a menu plays. One item: a song, playlist, album or artist. `list`: a song in
   * a list of songs and the songs after it, as Spotify plays a list from the song tapped. `whole`:
   * the list itself, for Play and Shuffle; an opened playlist or album is itself.
   */
  _spSel(
    person: MusicPersonConfig | undefined,
    i: number,
    list?: boolean,
    whole?: boolean,
  ): SpSel | null {
    const top = this._spTop();
    const items = (top && this.spc[`${person?.spotify ?? "undefined"}|${top.id}`]?.items) ?? [];
    const it = items[i];
    if (!list)
      return it?.can_play
        ? {
            key: spUri(it.media_content_id),
            title: it.title,
            uris: [spUri(it.media_content_id)],
            type: spType(it),
            it,
          }
        : null;
    if (whole && top?.play)
      return {
        key: top.id,
        title: top.n,
        uris: [spUri(top.id)],
        type: spType({ media_content_type: top.type }),
        all: true,
      };
    const songs = items.slice(i).filter((x) => x.can_play && spType(x) === "track");
    if (!songs.length) return null;
    // liked songs: Spotify plays them all as one; Music Assistant from the person's liked_songs
    const liked = whole && top?.id === LIKED;
    return {
      key: whole ? (top?.id ?? "") : spUri(it?.media_content_id),
      title: whole ? (top?.n ?? "") : (it?.title ?? ""),
      uris: songs.map((x) => spUri(x.media_content_id)),
      type: "track",
      all: !!whole,
      ctx: liked ? LIKED : null,
      ma: liked ? nonEmpty(person?.liked_songs) : null,
    };
  }

  /**
   * What Play next and Add to queue add to: what plays (or is paused) in the chosen place now,
   * through what plays it: Music Assistant's queue, Sonos's queue (Spotify links, from
   * link_account), or a person's Spotify (Spotify Connect: songs only, at the end).
   */
  _qTarget(person: MusicPerson | undefined): QueueTarget | null {
    const md = this.md;
    const pl = this.pl;
    if (!person || !md || !pl) return null;
    if (pl.target === "stereo") {
      const st = md.stereo;
      return st?.active && st.sp ? { kind: "spotify", ent: st.sp, name: st.name } : null;
    }
    const u =
      pl.target === "speaker"
        ? md.unit(pl.spk)
        : [...pl.rooms].map((id) => md.groupOf[id]).find((g) => g?.listed);
    if (!u?.listed || u.radio || u.line) return null;
    const name = this._gName(u.id);
    if (u.ma) return { kind: "ma", ent: u.ma, name };
    if (u.connect) return u.who.p?.spotify ? { kind: "spotify", ent: u.who.p.spotify, name } : null;
    return !u.spk && this.sonosOk && person.person === this.m.link_account
      ? { kind: "sonos", ent: u.coord, name }
      : null;
  }

  async _spItem(i: number): Promise<void> {
    const pl = this.pl;
    const person = this._spPerson();
    if (!person || !pl) return;
    const top = this._spTop();
    const it = top ? this.spc[`${person.spotify ?? ""}|${top.id}`]?.items[i] : undefined;
    if (!it) return;
    if (it.can_expand && !it.can_play) {
      this._spOpen(it);
      return;
    }
    // the stereo plays one song: Spotify keeps a queue of its own, which this page can't empty
    const song = spType(it) === "track" && pl.target !== "stereo";
    await this._spGo(person, this._spSel(person, i, song), "replace", null);
  }

  _spOpen(it: BrowseItem): void {
    this.fresh = true;
    this.pl?.path.push({
      id: it.media_content_id,
      type: it.media_content_type,
      n: it.title,
      play: it.can_play,
    });
    void this._loadSp();
    this.render(true);
  }

  async _spAll(shuffle: boolean): Promise<void> {
    const person = this._spPerson();
    const sel = person ? this._spSel(person, 0, true, true) : null;
    if (person && sel)
      await this._spGo(
        person,
        { ...sel, key: `spall:${this._spTop()?.id ?? ""}:${shuffle ? "1" : "0"}` },
        "replace",
        shuffle,
      );
  }

  /** ⋯ on a tile (i) or beside Play (-1): play, shuffle, play next, add to the queue, the songs. */
  async _spMenu(i: number): Promise<void> {
    const pl = this.pl;
    const person = this._spPerson();
    if (!person || !pl) return;
    const top = this._spTop();
    const whole = i < 0;
    const sel = whole ? this._spSel(person, 0, true, true) : this._spSel(person, i, false);
    if (!sel) return;
    const q = this._qTarget(person);
    const it = sel.it;
    const ctr = ["playlist", "album", "artist"].includes(sel.type);
    const songs = sel.type === "track";
    const opts: MenuOption[] = [];
    if (!whole) {
      opts.push({ k: "play", n: "Play", i: "play" });
      if (ctr) opts.push({ k: "shuffle", n: "Shuffle", i: "shuffle" });
    }
    if (q && q.kind !== "spotify") opts.push({ k: "next", n: "Play next", i: "queue" });
    if (q && (q.kind !== "spotify" || songs)) opts.push({ k: "add", n: "Add to queue", i: "qadd" });
    if (it?.can_expand) opts.push({ k: "open", n: "Show songs", i: "list" });
    const r = await this._menu(
      sel.title,
      q
        ? `${pl.target === "stereo" ? "" : "Plays "}in ${q.name}`
        : spType(it ?? { media_content_type: top?.type }).replace(/^./, (x) => x.toUpperCase()),
      opts,
    );
    if (!r) return;
    if (r === "open" && it) {
      this._spOpen(it);
      return;
    }
    if (r === "play") {
      await this._spItem(i);
      return;
    }
    if (r === "shuffle") {
      await this._spGo(person, sel, "replace", true);
      return;
    }
    await this._spQueue(person, whole ? { ...sel, key: `spq:${top?.id ?? ""}` } : sel, r, q);
  }

  /** Plays from Spotify in the chosen place. shuffle: true, false (in order), null (as it is). */
  async _spGo(
    person: MusicPerson,
    sel: SpSel | null,
    _how: string,
    shuffle: boolean | null,
  ): Promise<void> {
    const pl = this.pl;
    const md = this.md;
    if (!sel || !pl || !md) return;
    const k = sel.key.startsWith("spall:") ? sel.key : `sp:${sel.key}`;
    if (pl.target === "stereo") {
      await this._startStereo(
        person,
        sel.ctx ?? sel.uris[0] ?? null,
        sel.ctx ?? sel.type,
        sel.title,
        k,
        shuffle,
      );
      return;
    }
    const links = sel.uris.map(spLink);
    this._pend(k, () => false, { ms: 60000 });
    this.render(true);
    let coord: string | null;
    if (pl.target === "speaker") {
      // a Google speaker: through its Music Assistant player
      const u = md.unit(pl.spk);
      if (!u || !this._maUse(u.id)) {
        this._unpend(k);
        return;
      }
      if (u.active && u.id !== pl.g) {
        const t = this._busyText([{ name: u.spk ? u.name : and(u.names), busy: u }]);
        if (
          !(await this._dialog({
            title: t.title,
            text: t.text,
            ok: `Take ${u.spk ? u.name : and(u.names)}`,
          }))
        ) {
          this._unpend(k);
          return;
        }
      }
      coord = u.id;
    } else {
      coord = await this._rooms();
      if (!coord) {
        this._unpend(k);
        return;
      }
    }
    const at = coord;
    // Music Assistant plays it there when chosen and it has the player, else Sonos plays the link
    const ma = this._maUse(at);
    const sonosLink =
      pl.target !== "speaker" && this.sonosOk && person.person === this.m.link_account;
    if (!ma && !sonosLink) {
      this._unpend(k);
      this._snack(
        `${this._gName(at)} has no Music Assistant player, so ${poss(person.name)} Spotify can't play there.`,
        "",
        null,
        10000,
      );
      return;
    }
    const before = this._snapG(at, ma);
    this._pend(k, () => this._isStarted(at, before), {
      ms: 30000,
      fail: `${sel.title} didn't start. Try again.`,
    });
    this._started(at, sel.title, k, !!ma);
    const mt = ["track", "album", "playlist", "artist"].includes(sel.type)
      ? { media_type: sel.type }
      : {};
    // Sonos: the first song replaces the queue, the rest are added after it, then it shuffles them or not
    const viaSonos = async (): Promise<boolean> => {
      let ok = await this._call(
        "media_player",
        "play_media",
        { entity_id: at, media_content_id: links[0], media_content_type: "music" },
        sel.title,
      );
      for (const l of links.slice(1))
        if (ok)
          ok = await this._call(
            "media_player",
            "play_media",
            { entity_id: at, media_content_id: l, media_content_type: "music", enqueue: "add" },
            sel.title,
          );
      if (ok && shuffle !== null)
        await this._quiet("media_player", "shuffle_set", { entity_id: at, shuffle });
      return ok;
    };
    let ok: boolean;
    if (ma) {
      // Music Assistant shuffles what it is given when its queue shuffles; an album turns that off,
      // so Shuffle says it again after
      if (shuffle !== null)
        await this._quiet("media_player", "shuffle_set", { entity_id: ma, shuffle });
      ok = await this._call(
        "music_assistant",
        "play_media",
        {
          entity_id: ma,
          media_id: sel.ma ?? (links.length > 1 ? links : links[0]),
          ...(sel.ma ? { media_type: "playlist" } : mt),
          enqueue: "replace",
        },
        sel.title,
      );
      if (ok && shuffle)
        await this._quiet("media_player", "shuffle_set", { entity_id: ma, shuffle: true });
    } else ok = await viaSonos();
    if (!ok) {
      this._unpend(k);
      // Music Assistant did not take it: Sonos itself can, when it plays this account's links
      if (ma && sonosLink)
        this._snack(
          `Music Assistant couldn't play ${sel.title}.`,
          "Play through Sonos",
          () => {
            const b0 = this._snapG(at);
            this._pend(k, () => this._isStarted(at, b0), { ms: 30000 });
            this._started(at, sel.title, k);
            void viaSonos().then((y) => {
              if (!y) this._unpend(k);
            });
          },
          12000,
        );
    }
  }

  /** Adds to what plays now: next, after the song playing, or at the end. Spotify Connect adds songs at the end only. */
  async _spQueue(
    person: MusicPerson,
    sel: SpSel | null,
    how: string,
    q: QueueTarget | null = this._qTarget(person),
  ): Promise<void> {
    if (!q || !sel) return;
    const k = sel.key.startsWith("spq:") ? sel.key : `sp:${sel.key}`;
    const n = sel.uris.length;
    this._pend(k, () => false, { ms: 120000, label: "Adding…" });
    this.render(true);
    let ok: boolean;
    if (q.kind === "ma")
      ok = await this._call(
        "music_assistant",
        "play_media",
        {
          entity_id: q.ent,
          media_id: sel.ma ?? (n > 1 ? sel.uris.map(spLink) : spLink(sel.uris[0] ?? "")),
          ...(sel.ma
            ? { media_type: "playlist" }
            : ["track", "album", "playlist", "artist"].includes(sel.type)
              ? { media_type: sel.type }
              : {}),
          enqueue: how,
        },
        sel.title,
      );
    else {
      // one at a time; next puts each right after the song playing, so the last goes first
      const uris = how === "next" ? [...sel.uris].reverse() : sel.uris;
      ok = true;
      for (const u of uris)
        if (ok)
          ok = await this._call(
            "media_player",
            "play_media",
            q.kind === "sonos"
              ? {
                  entity_id: q.ent,
                  media_content_id: spLink(u),
                  media_content_type: "music",
                  enqueue: how,
                }
              : {
                  entity_id: q.ent,
                  media_content_id: u,
                  media_content_type: `spotify://${sel.type}`,
                  enqueue: "add",
                },
            sel.title,
          );
    }
    this._unpend(k);
    if (ok)
      this._snack(
        how === "next"
          ? `${sel.title} plays next in ${q.name}`
          : `Added ${n > 1 && !sel.all ? `${String(n)} songs` : sel.title} to the queue in ${q.name}`,
        "",
        null,
        6000,
      );
  }

  /** The receiver on, on its Spotify input, then that person's Spotify plays there. */
  async _startStereo(
    person: MusicPerson,
    uri: string | null,
    type: string | null,
    title: string | null,
    key: string,
    shuffle: boolean | null = null,
  ): Promise<void> {
    const md = this.md;
    const st = md?.stereo;
    if (!st) return;
    const sc = st.c;
    const R = sc.entity;
    if (
      st.tv &&
      !(await this._dialog({
        title: "Take the stereo from the TV?",
        text: "The TV is using the stereo. Its sound stops while music plays.",
        ok: "Play music",
      }))
    )
      return;
    const run = async (): Promise<void> => {
      this.stTry = { phase: "starting", t0: Date.now(), run };
      if (key)
        this._pend(key, (m) => !!m.stereo?.playing && m.stereo.sp === person.spotify, {
          ms: 45000,
        });
      this.render(true);
      const fail = (): void => {
        if (this.stTry) this.stTry.phase = "failed";
        if (key) this.busy?.delete(key);
        this.render(true);
      };
      const states = (): Hass["states"] => this._h?.states ?? {};
      const s: HassEntity | undefined = states()[R];
      const who = `${poss(person.name)} Spotify`;
      if (!s || OFF.includes(s.state)) {
        if (!(await this._call("media_player", "turn_on", { entity_id: R }, st.name))) {
          fail();
          return;
        }
        // a receiver ignores commands while it wakes
        await sleep(4000);
      }
      if (states()[R]?.attributes.source !== sc.spotify_source) {
        if (
          !(await this._call(
            "media_player",
            "select_source",
            { entity_id: R, source: sc.spotify_source },
            st.name,
          ))
        ) {
          fail();
          return;
        }
        await sleep(1500);
      }
      const dev = this.md?.stereo?.reach[person.person] ?? st.reach[person.person];
      if (
        !dev ||
        !(await this._call(
          "media_player",
          "select_source",
          { entity_id: person.spotify, source: dev },
          who,
        ))
      ) {
        fail();
        return;
      }
      await sleep(1000);
      // a choice plays at once; Continue moves what plays, or played last, over and makes sure it plays
      if (uri && shuffle !== null)
        await this._quiet("media_player", "shuffle_set", { entity_id: person.spotify, shuffle });
      if (
        !(await (uri
          ? this._call(
              "media_player",
              "play_media",
              {
                entity_id: person.spotify,
                media_content_id: uri,
                media_content_type: `spotify://${type ?? ""}`,
              },
              who,
            )
          : this._call("media_player", "media_play", { entity_id: person.spotify }, who)))
      ) {
        fail();
        return;
      }
      const ok = await this._wait(
        () => !!this.md?.stereo?.playing && this.md.stereo.sp === person.spotify,
        20000,
      );
      if (!ok) {
        fail();
        return;
      }
      this.stTry = null;
      this._started("stereo", title, key);
    };
    await run();
  }

  _wait(fn: () => boolean, ms: number): Promise<boolean> {
    return new Promise((res) => {
      const t0 = Date.now();
      const f = (): void => {
        if (fn()) {
          res(true);
          return;
        }
        if (Date.now() - t0 > ms) {
          res(false);
          return;
        }
        setTimeout(f, 500);
      };
      f();
    });
  }

  // ---------- loading ----------

  async _ws(msg: HassMessage): Promise<unknown> {
    const c = this._h?.connection;
    if (!c) throw new Error("house-view-card music: no connection to Home Assistant");
    return c.sendMessagePromise(msg);
  }

  async _loadQueue(): Promise<void> {
    const q = this.q;
    if (!q?.coord) return;
    try {
      const r = await this._ws({
        type: "call_service",
        domain: "sonos",
        service: "get_queue",
        service_data: {},
        target: { entity_id: q.coord },
        return_response: true,
      });
      const items = list(yaml(yaml(r).response)[q.coord]).filter(isYaml);
      if (this.q === q) {
        q.items = items;
        q.loading = false;
        q.error = false;
        this.render(true);
      }
    } catch (e) {
      console.warn("house-view-card music: get_queue failed", e);
      if (this.q === q) {
        q.loading = false;
        q.error = true;
        this.render(true);
      }
    }
  }

  /** The pictures of the Sonos favourites, and which are radio, every 10 minutes at most. */
  async _loadFav(): Promise<void> {
    if (Date.now() - this.fav.at < 600000 || this.fav.busy) return;
    this.fav.busy = true;
    const ent = this.m.rooms.map((r) => r.entity).find((id) => isLive(this._h?.states[id]));
    try {
      if (!ent) return;
      const root = await this._ws({
        type: "media_player/browse_media",
        entity_id: ent,
        media_content_id: "",
        media_content_type: "favorites",
      });
      for (const f of list(yaml(root).children).filter(isYaml)) {
        const sub = f.can_expand
          ? await this._ws({
              type: "media_player/browse_media",
              entity_id: ent,
              media_content_id: f.media_content_id,
              media_content_type: f.media_content_type,
            })
          : { children: [f] };
        for (const it of list(yaml(sub).children).filter(isYaml)) {
          const title = text(it.title);
          if (/audioBroadcast/i.test(str(f.media_content_id) ?? "") || it.media_class === "channel")
            this.fav.radio[title] = true;
          if (it.thumbnail) this.fav.img[title] = await this._sign(text(it.thumbnail));
        }
      }
      this.fav.at = Date.now();
      this.render();
    } catch (e) {
      console.warn("house-view-card music: favourites", e);
      this.fav.at = Date.now() - 540000;
    } finally {
      this.fav.busy = false;
    }
  }

  /** Home Assistant's own media proxy needs a signed path in an <img>. */
  async _sign(url: string): Promise<string> {
    if (!url.startsWith("/")) return url;
    try {
      const r = await this._ws({ type: "auth/sign_path", path: url, expires: 86400 });
      return nonEmpty(yaml(r).path) ?? url;
    } catch {
      return url;
    }
  }

  /** The person's Spotify account in Home Assistant; spotify_entry: in the YAML wins. */
  _spEntry(person: MusicPerson): string | null {
    const h = this._h;
    const e = person.spotify ? h?.entities?.[person.spotify] : undefined;
    const d = e?.device_id ? h?.devices?.[e.device_id] : null;
    return (
      nonEmpty(person.spotify_entry) ??
      nonEmpty(d?.primary_config_entry) ??
      nonEmpty(d?.config_entries?.[0]) ??
      null
    );
  }

  async _loadSp(): Promise<void> {
    const pl = this.pl;
    const person = this.md?.people.find((p) => p.person === pl?.person);
    const top = pl?.path[pl.path.length - 1];
    if (!person?.spotify || !top) return;
    const key = `${person.spotify}|${top.id}`;
    const c = this.spc[key];
    if (c && !c.error && Date.now() - c.at < 300000) return;
    this.spc[key] = { loading: true, items: [], at: Date.now() };
    try {
      // Home Assistant's Spotify player browses only while that account plays something; a Sonos
      // room browses every Spotify account at any time, so the library goes through one
      const entry = this._spEntry(person);
      const via = this.m.rooms.map((r) => r.entity).find((id) => isLive(this._h?.states[id]));
      const msg: HassMessage =
        entry && via
          ? {
              type: "media_player/browse_media",
              entity_id: via,
              media_content_type: top.type,
              media_content_id: top.id.startsWith("spotify://")
                ? top.id
                : `spotify://${entry}/${top.id}`,
            }
          : {
              type: "media_player/browse_media",
              entity_id: person.spotify,
              media_content_id: top.id,
              media_content_type: top.type,
            };
      const r = await this._ws(msg);
      this.spc[key] = {
        items: list(yaml(r).children).filter(isYaml).map(browseItem),
        at: Date.now(),
      };
    } catch (e) {
      console.warn("house-view-card music: Spotify browse failed", person.spotify, top, e);
      const why = isYaml(e) ? or(e.message, e.code) : e;
      this.spc[key] = {
        error: true,
        msg: (text(or(why, "")).split("\n")[0] ?? "").slice(0, 160),
        items: [],
        at: Date.now(),
      };
    }
    this.render(true);
  }
}
