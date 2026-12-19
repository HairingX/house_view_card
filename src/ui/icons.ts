/**
 * Icons and pictures wherever the card shows one: its own drawings, Home Assistant's icons, an
 * entity's own icon or picture, an image, an integration's logo, and a picture drawn as a shape in
 * the colour around it. An icon Home Assistant does not know is marked as missing.
 *
 * @packageDocumentation
 */

import { attr } from "../core/hass.ts";
import { or, text, yaml } from "../core/values.ts";
import { DEFAULT_ICONS } from "../config/icons.ts";
import { brandName, brandUrl, picKind, plainLogo } from "../model/icons.ts";
import { HouseView } from "./card.ts";
import { Ticker } from "./controllers.ts";
import {
  LAMP_ICONS,
  SHADES_ALL,
  SHADE_CLOSED,
  SHADE_FLOOR,
  SHADE_OPEN,
  SHADE_PRIVACY,
} from "./glyphs.ts";
import { add, paint } from "./lit.ts";
import { html, type TemplateResult } from "lit";
import type { HaIcon, HaSvgIcon, PicEl, StateIcon } from "./types.ts";
import { warn } from "../core/log.ts";

function isLamp(name: unknown): name is keyof typeof LAMP_ICONS {
  return typeof name === "string" && Object.hasOwn(LAMP_ICONS, name);
}

function lampIcon(name: unknown): TemplateResult | undefined {
  return isLamp(name) ? LAMP_ICONS[name] : undefined;
}

const SHADES: Readonly<Record<string, TemplateResult>> = {
  shades: SHADES_ALL,
  "shade-open": SHADE_OPEN,
  "shade-closed": SHADE_CLOSED,
  "shade-floor": SHADE_FLOOR,
  "shade-privacy": SHADE_PRIVACY,
};

/** An icon that has not loaded by now is checked again; one still without a picture is missing. */
const ICON_WAIT = 3000;
const ICON_MISSING_AFTER = 5000;
const ICON_AGAIN = 5500;
/** As Home Assistant's own frontend does: the brands token lasts an hour. */
const BRAND_TOKEN_EVERY = 30 * 60 * 1000;

const methods: Pick<
  HouseView,
  | "_ic"
  | "_iconEl"
  | "_icon"
  | "_iconCheckSoon"
  | "_iconCheck"
  | "_picOf"
  | "_brandSrc"
  | "_brandToken"
  | "_brandImg"
  | "_fillBrands"
  | "_tint"
  | "_picImg"
  | "_fillPics"
> &
  ThisType<HouseView> = {
  _ic(name) {
    return this._config.ui.icons[name] ?? DEFAULT_ICONS[name];
  },

  _iconEl(host, icon, fallback) {
    const lamp = lampIcon(icon);
    if (lamp) {
      add(host, lamp);
      return null;
    }
    if (icon && this._picOf(icon) !== "icon" && this._picImg(host, text(icon))) return null;
    const name = String(icon);
    if (name.startsWith("mdi:") && customElements.get("ha-icon")) {
      const hi = document.createElement("ha-icon");
      hi.setAttribute("icon", name);
      host.appendChild(hi);
      return null;
    }
    if (customElements.get("ha-state-icon")) {
      const si: StateIcon = document.createElement("ha-state-icon");
      host.appendChild(si);
      return si;
    }
    add(host, lampIcon(fallback) ?? LAMP_ICONS.ceiling);
    return null;
  },

  _icon(host, name, color) {
    const svg = Object.hasOwn(SHADES, name) ? SHADES[name] : undefined;
    if (svg) {
      add(host, svg);
      return;
    }
    if (this._picImg(host, name)) return;
    if (customElements.get("ha-icon")) {
      const i = document.createElement("ha-icon");
      i.setAttribute("icon", name);
      if (color) i.style.color = color;
      host.appendChild(i);
    }
  },

  // An icon name Home Assistant does not know draws nothing at all, so a marker would be blank.
  _iconCheckSoon() {
    clearTimeout(this._icT);
    this._icT = setTimeout(() => {
      this._iconCheck();
    }, ICON_WAIT);
  },

  _iconCheck() {
    const seen = (this._icSeen ??= new WeakMap());
    const now = Date.now();
    let again = false;
    for (const hi of this.shadowRoot?.querySelectorAll<HaIcon>("ha-icon") ?? []) {
      const name = or(hi.getAttribute("icon"), hi.icon);
      // Only Home Assistant's own ha-icon tells whether its picture loaded.
      if (!name?.includes(":") || hi.dataset.miss || !("_path" in hi)) continue;
      const p = hi._path || hi.shadowRoot?.querySelector<HaSvgIcon>("ha-svg-icon")?.path;
      if (p || hi._legacy) {
        seen.delete(hi);
        continue;
      }
      const t = seen.get(hi);
      if (!t) {
        seen.set(hi, now);
        again = true;
        continue;
      }
      if (now - t < ICON_MISSING_AFTER) {
        again = true;
        continue;
      }
      hi.dataset.miss = name;
      hi.setAttribute("icon", this._ic("icon_missing"));
      hi.classList.add("icmiss");
      hi.title = `Icon not found: ${name}`;
      warn(`icons: no icon called ${name}; the names are at pictogrammers.com/library/mdi`);
    }
    if (again) {
      clearTimeout(this._icT);
      this._icT = setTimeout(() => {
        this._iconCheck();
      }, ICON_AGAIN);
    }
  },

  _picOf(v) {
    return picKind(v);
  },

  _brandSrc(v) {
    const name = brandName(v);
    if (name === null) return "";
    if (this._brandTok === false) return brandUrl(name, false);
    if (!this._brandTok) {
      this._brandToken();
      return "";
    }
    return brandUrl(name, this._brandTok);
  },

  _brandToken() {
    if (this._brandAsk || !this._hass?.connection) return;
    this._brandAsk = true;
    const get = (): void => {
      const conn = this._hass?.connection;
      if (!conn) return;
      conn.sendMessagePromise({ type: "brands/access_token" }).then(
        (r) => {
          const token = yaml(r).token;
          if (token && token !== this._brandTok) {
            this._brandTok = text(token);
            this._fillBrands();
          }
        },
        () => {
          if (!this._brandTok) {
            this._brandTok = false;
            this._fillBrands();
          }
        },
      );
    };
    new Ticker(this, BRAND_TOKEN_EVERY, get, true);
  },

  _brandImg(img) {
    const src = this._brandSrc(img.dataset.brand);
    if (!src) return;
    const want = img.dataset.plain ? plainLogo(src) : src;
    if (img.getAttribute("src") === want) return;
    // A missing logo for a dark background falls back to the plain one; a missing plain one hides.
    img.onerror = () => {
      if (!img.dataset.plain) {
        img.dataset.plain = "1";
        this._brandImg(img);
      } else img.hidden = true;
    };
    img.hidden = false;
    img.src = want;
  },

  _fillBrands() {
    for (const img of this.shadowRoot?.querySelectorAll<HTMLImageElement>("img[data-brand]") ?? [])
      this._brandImg(img);
    for (const sp of this.shadowRoot?.querySelectorAll<HTMLElement>('[data-tint^="brand:"]') ?? [])
      this._tint(sp);
  },

  _tint(sp) {
    const v = sp.dataset.tint ?? "";
    const brand = v.startsWith("brand:");
    const src = brand ? this._brandSrc(v) : v;
    if (!src || sp.dataset.src === src) return;
    sp.dataset.src = src;
    const use = (u: string): void => {
      const m = `url("${u.replace(/"/g, "%22")}")`;
      sp.style.setProperty("-webkit-mask-image", m);
      sp.style.maskImage = m;
    };
    // Loaded first for its proportions, and for a logo the plain one when there is no dark one.
    const im = new Image();
    im.onload = () => {
      if (sp.dataset.src !== src) return;
      if (im.naturalWidth && im.naturalHeight)
        sp.style.aspectRatio = `${String(im.naturalWidth)} / ${String(im.naturalHeight)}`;
      use(im.src);
    };
    im.onerror = () => {
      if (brand && im.src.includes("/dark_")) im.src = plainLogo(im.src);
    };
    im.src = src;
  },

  _picImg(host, v) {
    const k = this._picOf(v);
    const img = document.createElement("img");
    img.className = "pic";
    img.alt = "";
    if (k === "brand") {
      img.dataset.brand = v;
      host.appendChild(img);
      this._brandImg(img);
      return true;
    }
    if (k === "tint") {
      const sp = document.createElement("span");
      sp.className = "pic tint";
      sp.dataset.tint = v.slice(5);
      host.appendChild(sp);
      this._tint(sp);
      return true;
    }
    if (k === "url") {
      img.src = v;
      host.appendChild(img);
      return true;
    }
    if (k !== "entity") return false;
    const sp = document.createElement("span");
    sp.className = "picent";
    sp.dataset.pe = v;
    host.appendChild(sp);
    (this._picEls ??= new Set<PicEl>()).add(sp);
    this._fillPics();
    return true;
  },

  _fillPics() {
    if (!this._picEls?.size || !this._hass) return;
    for (const sp of [...this._picEls]) {
      if (!sp.isConnected && sp._seen) {
        this._picEls.delete(sp);
        continue;
      }
      sp._seen = Boolean(sp._seen) || sp.isConnected;
      const st = this._hass.states[sp.dataset.pe ?? ""];
      const pic = attr(st, "entity_picture");
      const icon = attr(st, "icon");
      const key = text(or(pic, or(icon, "")));
      if (sp.dataset.k === key) continue;
      sp.dataset.k = key;
      paint(
        sp,
        pic
          ? html`<img class="pic" src=${text(pic)} alt="">`
          : html`<ha-icon icon=${text(or(icon, this._ic("no_icon")))}></ha-icon>`,
      );
    }
  },
};

Object.assign(HouseView.prototype, methods);
