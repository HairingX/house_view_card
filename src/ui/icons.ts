/**
 * Icons and pictures wherever the card shows one: its own drawings, Home Assistant's icons, an
 * entity's own icon or picture, an image, an integration's logo, and a picture drawn as a shape in
 * the colour around it. An icon Home Assistant does not know is marked as missing.
 *
 * @packageDocumentation
 */

import { attr } from "../core/hass.ts";
import { or, text, yaml } from "../core/values.ts";
import { DEFAULT_ICONS, type IconName } from "../config/icons.ts";
import { brandName, brandUrl, picKind, plainLogo } from "../model/icons.ts";
import type { HouseView } from "./card.ts";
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
import type { HaIcon, HaSvgIcon, StateIcon } from "./types.ts";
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

/** The house's icons and pictures: drawn by kind, logos with their token, and the icon check. */
export class Icons {
  readonly #house: HouseView;
  /** Each entity's picture drawn, with its entity and whether it has been on the page. */
  readonly #pics = new Map<HTMLElement, { id: string; seen: boolean }>();
  #token: string | false | undefined;
  #asked = false;
  #watching = false;
  #checkT: ReturnType<typeof setTimeout> | undefined;
  readonly #seen = new WeakMap<Element, number>();

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** The icon of one of the card's own roles, as `ui.icons` sets it. */
  of(name: IconName): string {
    return this.#house._config.ui.icons[name] ?? DEFAULT_ICONS[name];
  }

  /**
   * Draws an item's icon: a lamp, a picture, or Home Assistant's icon.
   *
   * @param fallback - The card's lamp drawn where Home Assistant's icons are not there.
   * @returns The state icon to give the entity when the icon is the entity's own, else null.
   */
  item(host: HTMLElement, icon: unknown, fallback?: string): StateIcon | null {
    const lamp = lampIcon(icon);
    if (lamp) {
      add(host, lamp);
      return null;
    }
    if (icon && picKind(icon) !== "icon" && this.#picture(host, text(icon))) return null;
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
  }

  /** Draws a curtain picture, a picture, or Home Assistant's icon, in `color` when one is given. */
  draw(host: HTMLElement, name: string, color?: string): void {
    const svg = Object.hasOwn(SHADES, name) ? SHADES[name] : undefined;
    if (svg) {
      add(host, svg);
      return;
    }
    if (this.#picture(host, name)) return;
    if (customElements.get("ha-icon")) {
      const i = document.createElement("ha-icon");
      i.setAttribute("icon", name);
      if (color) i.style.color = color;
      host.appendChild(i);
    }
  }

  /** Checks the icons drawn in `root` from now on, and marks one Home Assistant does not know. */
  watch(root: ShadowRoot): void {
    if (this.#watching) return;
    this.#watching = true;
    new MutationObserver(() => {
      this.#checkSoon(root);
    }).observe(root, { childList: true, subtree: true });
  }

  // An icon name Home Assistant does not know draws nothing at all, so a marker would be blank.
  #checkSoon(root: ShadowRoot): void {
    clearTimeout(this.#checkT);
    this.#checkT = setTimeout(() => {
      this.#check(root);
    }, ICON_WAIT);
  }

  #check(root: ShadowRoot): void {
    const seen = this.#seen;
    const now = Date.now();
    let again = false;
    for (const hi of root.querySelectorAll<HaIcon>("ha-icon")) {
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
      hi.setAttribute("icon", this.of("icon_missing"));
      hi.classList.add("icmiss");
      hi.title = `Icon not found: ${name}`;
      warn(`icons: no icon called ${name}; the names are at pictogrammers.com/library/mdi`);
    }
    if (again) {
      clearTimeout(this.#checkT);
      this.#checkT = setTimeout(() => {
        this.#check(root);
      }, ICON_AGAIN);
    }
  }

  /**
   * The address of an integration's logo, `brand:<name>`; empty while the token is asked for, or
   * for a name that is none.
   */
  brandSrc(v: unknown): string {
    const name = brandName(v);
    if (name === null) return "";
    if (this.#token === false) return brandUrl(name, false);
    if (!this.#token) {
      this.#askToken();
      return "";
    }
    return brandUrl(name, this.#token);
  }

  #askToken(): void {
    const house = this.#house;
    if (this.#asked || !house._hass?.connection) return;
    this.#asked = true;
    const get = (): void => {
      const conn = house._hass?.connection;
      if (!conn) return;
      conn.sendMessagePromise({ type: "brands/access_token" }).then(
        (r) => {
          const token = yaml(r).token;
          if (token && token !== this.#token) {
            this.#token = text(token);
            this.#fillBrands();
          }
        },
        () => {
          if (!this.#token) {
            this.#token = false;
            this.#fillBrands();
          }
        },
      );
    };
    new Ticker(house, BRAND_TOKEN_EVERY, get, true);
  }

  /** Shows the logo an image's `data-brand` names, once its address is known. */
  brandImg(img: HTMLImageElement): void {
    const src = this.brandSrc(img.dataset.brand);
    if (!src) return;
    const want = img.dataset.plain ? plainLogo(src) : src;
    if (img.getAttribute("src") === want) return;
    // A missing logo for a dark background falls back to the plain one; a missing plain one hides.
    img.onerror = () => {
      if (!img.dataset.plain) {
        img.dataset.plain = "1";
        this.brandImg(img);
      } else img.hidden = true;
    };
    img.hidden = false;
    img.src = want;
  }

  // The token arrives after the house is on the page, so its root is there.
  #fillBrands(): void {
    const root = this.#house.renderRoot;
    for (const img of root.querySelectorAll<HTMLImageElement>("img[data-brand]"))
      this.brandImg(img);
    for (const sp of root.querySelectorAll<HTMLElement>('[data-tint^="brand:"]')) this.tint(sp);
  }

  /** Draws the picture an element's `data-tint` names as a shape in the colour around it. */
  tint(sp: HTMLElement): void {
    const v = sp.dataset.tint ?? "";
    const brand = v.startsWith("brand:");
    const src = brand ? this.brandSrc(v) : v;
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
  }

  #picture(host: HTMLElement, v: string): boolean {
    const k = picKind(v);
    const img = document.createElement("img");
    img.className = "pic";
    img.alt = "";
    if (k === "brand") {
      img.dataset.brand = v;
      host.appendChild(img);
      this.brandImg(img);
      return true;
    }
    if (k === "tint") {
      const sp = document.createElement("span");
      sp.className = "pic tint";
      sp.dataset.tint = v.slice(5);
      host.appendChild(sp);
      this.tint(sp);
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
    this.#pics.set(sp, { id: v, seen: false });
    this.fill();
    return true;
  }

  /** Shows each entity's picture drawn as Home Assistant has it now, else its icon. */
  fill(): void {
    const hass = this.#house._hass;
    if (!hass) return;
    for (const [sp, pe] of this.#pics) {
      if (!sp.isConnected && pe.seen) {
        this.#pics.delete(sp);
        continue;
      }
      pe.seen ||= sp.isConnected;
      const st = hass.states[pe.id];
      const pic = attr(st, "entity_picture");
      const icon = attr(st, "icon");
      const key = text(or(pic, or(icon, "")));
      if (sp.dataset.k === key) continue;
      sp.dataset.k = key;
      paint(
        sp,
        pic
          ? html`<img class="pic" src=${text(pic)} alt="">`
          : html`<ha-icon icon=${text(or(icon, this.of("no_icon")))}></ha-icon>`,
      );
    }
  }
}
