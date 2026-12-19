/**
 * The card and Home Assistant: its configuration loaded, what it watches, its state read and
 * drawn, services called.
 *
 * @packageDocumentation
 */

import { load as loadYaml } from "js-yaml";
import { html } from "lit";
import { isYaml, toNum, yaml, type Yaml } from "../core/values.ts";
import { idleUi, normalize } from "../config/card.ts";
import { HOUSE, MANIFEST } from "../config/house-schema.ts";
import { readManifest } from "../config/manifest.ts";
import { normMusic } from "../config/music.ts";
import { issueText, unknownKeys } from "../config/schema.ts";
import { climateReading, entityLabel, entityOn } from "../model/climate.ts";
import { backgroundColor, dayFactor } from "../model/day.ts";
import { musicEntities, resolveMusic } from "../model/music.ts";
import { watched } from "../model/watched.ts";
import { HouseViewCard } from "./card.ts";
import { paint } from "./lit.ts";
import { MusicPage } from "./music/page.ts";

/** The colour of a light that does not give its own. */
const WARM = [1, 0.73, 0.45];

/** A message for the card's error box: the first line of what went wrong. */
function firstLine(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  const end = message.indexOf("\n");
  return end < 0 ? message : message.slice(0, end);
}

/** Reads a configuration file of the house: YAML, or nothing. */
async function fetchConfig(url: string): Promise<Yaml> {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${url}: HTTP ${String(r.status)}`);
  const text = await r.text();
  let file: unknown;
  try {
    file = loadYaml(text);
  } catch (e) {
    throw new Error(`${url}: ${firstLine(e)}`, { cause: e });
  }
  return isYaml(file) ? file : {};
}

const methods: Pick<
  HouseViewCard,
  | "setConfig"
  | "getCardSize"
  | "getGridOptions"
  | "_update"
  | "_loadNew"
  | "_load"
  | "_watched"
  | "_changed"
  | "_img"
  | "_screenAngle"
  | "_st"
  | "_num"
  | "_fmt"
  | "_pref"
  | "_svc"
  | "_dayFactor"
  | "_applyBg"
  | "_render"
> &
  ThisType<HouseViewCard> = {
  setConfig(config) {
    if (!config.config && !config.tabs)
      throw new Error("Add config: /local/.../house.yaml or tabs: to the card");
    if (config.config !== undefined && typeof config.config !== "string")
      throw new Error("config: must be the path of a YAML file");
    if (config.tabs !== undefined && !Array.isArray(config.tabs))
      throw new Error("tabs: must be a list");
    this._inline = config;
    if (this._hass) this._loadNew();
  },

  getCardSize() {
    return 8;
  },

  getGridOptions() {
    return { columns: "full", min_columns: 6 };
  },

  _update(old, hass) {
    // Home Assistant replaces a state object only when that entity changes.
    if (old && !this._changed(old, hass)) {
      if (old.states !== hass.states) {
        this._renderWarnings();
        if (this._roomOpen) this._renderRoomPanel();
        this._sheetRender?.();
      }
      return;
    }
    this._render();
  },

  _loadNew() {
    const config = this._inline;
    if (config && !this._built && !this._musicPage && this._loadedConfig !== config)
      void this._load(config);
  },

  async _load(inline) {
    if (this._loading) return;
    this._loading = true;
    this._loadedConfig = inline;
    try {
      const file = typeof inline.config === "string" ? await fetchConfig(inline.config) : {};
      const fileUi = file.ui;
      const inlineUi = inline.ui;
      // ui: options in the card's own config add to the file's.
      const raw: Yaml = {
        ...file,
        ...inline,
        ...(isYaml(fileUi) && isYaml(inlineUi) ? { ui: { ...fileUi, ...inlineUi } } : {}),
      };
      this._cfgIssues = unknownKeys(raw, HOUSE).map(issueText);
      if (this._cfgIssues.length)
        console.warn(`house-view-card: options not known\n${this._cfgIssues.join("\n")}`);
      if (raw.page === "music") {
        const music = normMusic(raw.music);
        if (!music) throw new Error("page: music needs music: in the configuration");
        this._musicPage = new MusicPage(this, { music, idle: idleUi(yaml(raw.ui).idle) });
        if (this._hass) this._musicPage.hass = this._hass;
        return;
      }
      this._config = normalize(raw);
      const man = this._config.background.manifest;
      if (!man) throw new Error("background.manifest is required");
      this._base = man.replace(/[^/]*$/, "");
      const res = await fetch(man, { cache: "no-cache" });
      if (!res.ok) throw new Error(`${man}: HTTP ${String(res.status)}`);
      const json: unknown = await res.json();
      const read = readManifest(json, man);
      const packIssues = unknownKeys(json, MANIFEST).map((i) => `${man}: ${issueText(i)}`);
      if (packIssues.length) {
        console.warn(`house-view-card: options not known\n${packIssues.join("\n")}`);
        this._cfgIssues = [...this._cfgIssues, ...packIssues];
      }
      let { width, height } = read;
      if (!width || !height) {
        // A flat floor plan without its size: read it from the picture.
        const img = new Image();
        img.src = `${this._base}${read.day}`;
        await img.decode();
        width = img.naturalWidth;
        height = img.naturalHeight;
      }
      this._m = { ...read, width, height };
    } catch (e) {
      this._loading = false;
      paint(
        this,
        html`<ha-card><div style="padding:16px;color:var(--error-color,#db4437)">house-view-card: ${e instanceof Error ? e.message : String(e)}</div></ha-card>`,
      );
      // A configuration given while this one was loading has not been tried yet.
      this._loadNew();
      return;
    }
    this._built = true;
    this._ids = this._watched();
    this._build();
    this._render();
    this._fromUrl(true);
  },

  _watched(given) {
    const h = given ?? this._hass;
    const music = this._config.music;
    // The Music link: what plays, and who; players found in Home Assistant too.
    const more = music && h ? musicEntities(resolveMusic(h, music)) : [];
    return watched(this._config, this._m.lights, more);
  },

  _changed(a, b) {
    // Players found in Home Assistant: again when one is added or deleted.
    if (this._config.music && this._idsE !== b.entities) {
      this._idsE = b.entities;
      this._ids = this._watched(b);
      this._refs = null;
      return true;
    }
    if (this._ids.some((id) => a.states[id] !== b.states[id])) return true;
    // Room chips show the last scene run.
    if (!this._sceneIds || Date.now() - this._sceneT > 60000) {
      this._sceneT = Date.now();
      this._sceneIds = this._roomItems.flatMap((r) => this._roomScenes(r, b));
    }
    return this._sceneIds.some((id) => a.states[id] !== b.states[id]);
  },

  _img(name) {
    return `${this._base}${name}?v=${String(this._m.revision ?? 1)}`;
  },

  _screenAngle(v) {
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
  },

  _st(id) {
    return id ? this._hass?.states[id] : undefined;
  },

  _num(id) {
    const v = toNum(this._st(id)?.state);
    return Number.isFinite(v) ? v : NaN;
  },

  _fmt(id, blank = "") {
    const s = this._st(id);
    if (!s || ["unknown", "unavailable"].includes(s.state)) return blank;
    if (this._hass?.formatEntityState) return this._hass.formatEntityState(s);
    const u = s.attributes.unit_of_measurement;
    return typeof u === "string" && u ? `${s.state} ${u}` : s.state;
  },

  _pref(k, v) {
    // Private windows may refuse storage.
    try {
      if (v === undefined) return localStorage.getItem("house-view-card." + k);
      localStorage.setItem("house-view-card." + k, v);
    } catch {
      // Not kept.
    }
    return v;
  },

  _svc(domain, service, data) {
    void this._hass?.callService(domain, service, data);
  },

  _dayFactor() {
    return this._hass ? dayFactor(this._hass, this._config.background) : 1;
  },

  _applyBg() {
    const bg = this._bg;
    if (!bg) return;
    this._card.style.backgroundColor = backgroundColor(bg.night, bg.day, this._day ?? 0);
  },

  _render() {
    const h = this._hass;
    if (!this._glows || !h) return;
    for (const { el } of this._els) if (el._hv) el.classList.toggle("gone", this._gone(el._hv));
    const day = Math.round(this._dayFactor() * 50) / 50;
    if (day !== this._day) {
      this._day = day;
      this._dayimg.style.opacity = String(day);
      for (const r of this._rooms ?? []) if (r.imgs) r.imgs.di.style.opacity = String(day);
      this._applyBg();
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
    for (const { it, g } of this._softGlows) {
      const s = h.states[it.entity ?? ""];
      const on = s?.state === "on";
      const rgb = rgbOf(s?.attributes.rgb_color) ?? [255, 196, 128];
      g.style.setProperty("--gc", rgb.join(","));
      g.style.opacity = on ? String(lit(s) * toNumOr(it.gain, 0.9)) : "0";
    }
    for (const { it, b, si, layer } of this._lights) {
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
    for (const { it, b, si, lb } of this._ents) {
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
    this._renderWarnings();
    this._renderMusicLink();
    if (this._roomOpen) this._renderRoomPanel();
    this._renderCovers();
    if (this._tabHas("motion")) this._renderMotion();
    this._renderWaste();
    this._renderCams();
    for (const v of this._camViews) if (v.hass !== undefined) v.hass = h;
    this._drawApps();
    this._drawEvs();
    for (const { it, t, v, tg, hu, fo, co } of this._climates) {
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
      t.classList.toggle("heating", r.heating);
      t.classList.toggle("unavailable", r.unavailable);
      t.title = `${this._itemName(it)}${r.heating ? " · heating" : ""}`;
    }
  },
};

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

Object.assign(HouseViewCard.prototype, methods);
