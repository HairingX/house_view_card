/**
 * The charger and the cars on the house: their markers, what they are doing, what charging
 * needs, and the charging window they open.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import type { Yaml } from "../../core/values.ts";
import { nonEmpty, num } from "../../core/values.ts";
import {
  carAt,
  carNow,
  carOf,
  chargerLight,
  chargerNow,
  chargingWindow,
  kwhOf,
  kwhWrite,
  minutesLeft,
  minutesOf,
  minutesWrite,
  plan,
  planCar,
  stateOf,
  unlocked,
  valueText,
} from "../../model/ev.ts";
import type { CarNow, ChargerNow, Light, Plan, States } from "../../model/ev.ts";
import type { EvItem } from "../../config/card.ts";
import type { WindowConfig } from "../../config/windows.ts";
import type { EvMarker, Own } from "../types.ts";
import { readWindow } from "../../config/windows.ts";
import type { HouseView } from "../card.ts";
import { paint } from "../lit.ts";
import { one } from "./dom.ts";
import type { EvParts, PartFn } from "./types.ts";
import { CarPanes } from "./car.ts";
import { ChargerParts } from "./parts.ts";
import { Prices } from "./prices.ts";
import { t } from "../../core/i18n.ts";

function onEnter(el: HTMLElement, open: () => void): void {
  el.addEventListener("click", open);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") open();
  });
}

/**
 * The house's charger and cars: their markers, what each is doing, the charging plan, and the
 * charging window with its parts.
 */
export class Ev {
  readonly #house: HouseView;
  /** Every marker of the charger or a car, as built. */
  markers: EvMarker[] = [];
  /** The car the plan is for, as chosen in the window. */
  planFor: number | undefined;
  /** The electricity prices: their chart and the charger's tiny bars. */
  readonly prices: Prices;
  /** The charger's parts of a window. */
  readonly charger: ChargerParts;
  /** The cars' panes in the charging window. */
  readonly cars: CarPanes;

  constructor(house: HouseView) {
    this.#house = house;
    this.prices = new Prices(house, this);
    this.charger = new ChargerParts(house, this);
    this.cars = new CarPanes(house, this);
  }

  /** Home Assistant's states, or none before it has given them. */
  get states(): States {
    return this.#house._hass?.states ?? {};
  }

  /** The user's language, for numbers and times; the browser's when the profile gives none. */
  get lang(): Intl.LocalesArgument {
    return nonEmpty(this.#house._hass?.locale?.language) ?? [];
  }

  /** The car the YAML has at this place, if any. */
  car(i: unknown): Yaml | undefined {
    return carAt(this.#house._config.ev?.cars ?? [], i);
  }

  /** What a car is doing now. */
  carNow(c: Yaml): CarNow {
    return carNow(this.states, c, Date.now());
  }

  /** What the charger is doing now. */
  chargerNow(): ChargerNow {
    return chargerNow(this.states, this.#house._config.ev?.charger ?? {});
  }

  /** A time of day an entity holds, in minutes after midnight. */
  minutes(id: unknown): number {
    return minutesOf(stateOf(this.states, id));
  }

  /** Sets a time of day, in minutes after midnight, on an entity; nothing without one. */
  setMinutes(id: unknown, min: number): void {
    const h = this.#house;
    const key = nonEmpty(id);
    if (key === null) return;
    const [domain, service, data] = minutesWrite(key, min, h._st(key));
    h._svc(domain, service, data);
  }

  /** The energy an entity holds, in kWh. */
  kwh(id: unknown): number {
    return kwhOf(this.states, id);
  }

  /** Sets an energy, in kWh, on an entity in the unit it takes; nothing without one. */
  setKwh(id: unknown, kwh: number): void {
    const h = this.#house;
    const key = nonEmpty(id);
    if (key === null) return;
    const [domain, service, data] = kwhWrite(key, kwh, h._st(key));
    h._svc(domain, service, data);
  }

  /** The place of the car the plan is for, or -1 when there is none. */
  planCar(): number {
    return planCar(this.states, this.#house._config.ev?.cars ?? [], this.planFor, Date.now());
  }

  /** What charging the planned car needs, to the target given or its own. */
  plan(target?: number): Plan | null {
    return plan(this.states, this.#house._config.ev, this.planFor, target, Date.now());
  }

  /** The minutes left until the time an entity gives. */
  minutesLeft(id: unknown): number {
    return minutesLeft(stateOf(this.states, id), Date.now());
  }

  /** Builds a marker: the charger's status light, or a car's charge on the house or its roof. */
  build(it: EvItem, own: Own): void {
    const h = this.#house;
    const open = (): void => {
      void this.sheet(it.show === "car" ? it.car : "charger");
    };
    const icon = nonEmpty(it.icon);
    if (it.show === "charger") {
      // the status light as a ring at the charger, what it means in a label up on the wall
      const tile = own(document.createElement("div"));
      tile.className += " ent d-icon evc";
      tile.setAttribute("role", "button");
      tile.tabIndex = 0;
      h._at(tile, it.at, it.compact_at);
      const side =
        it.label_position === "left" ||
        it.label_position === "right" ||
        it.label_position === "down"
          ? it.label_position
          : "up";
      paint(
        tile,
        html`<span class="ai"></span><div class="evlab ${side}"><i></i><b></b><small></small></div>`,
      );
      h.icons.draw(one(tile, ".ai"), icon ?? h.icons.of("charger"));
      onEnter(tile, open);
      h._world.appendChild(tile);
      this.markers.push({ it, t: tile, v: one(tile, ".evlab b"), ph: one(tile, ".evlab small") });
      return;
    }
    if (it.style === "roof") {
      // lying in the roof's plane, along the car: heading is its direction in the house, degrees from +x
      const tile = own(document.createElement("div"));
      tile.className += " evroof";
      h._at(tile, it.at, it.compact_at);
      const P = h._m.projection ?? { ux: 1, uy: 0, vx: 0, vy: -1 };
      const W = h._m.width;
      const H = h._m.height;
      const hd = ((num(it.heading) ?? 0) * Math.PI) / 180;
      const scr = (dx: number, dy: number): [number, number] => [
        (P.ux * dx + P.uy * dy) * W,
        (P.vx * dx + P.vy * dy) * H,
      ];
      let ex = scr(Math.cos(hd), Math.sin(hd));
      let ey = scr(Math.sin(hd), -Math.cos(hd));
      if (ex[0] < 0) {
        // reads left to right
        ex = [-ex[0], -ex[1]];
        ey = [-ey[0], -ey[1]];
      }
      const L = Math.hypot(...ex);
      const m = [ex[0] / L, ex[1] / L, ey[0] / L, ey[1] / L].map((v) => v.toFixed(4));
      tile.style.transform = `matrix(${m.join(", ")}, 0, 0) translate(-50%, -50%)`;
      // its size in metres on the roof, but never too small to read on a phone
      tile.style.fontSize = `max(9px, ${((((num(it.size) === undefined || it.size === 0 ? 0.55 : Number(it.size)) * L) / W) * 100).toFixed(3)}cqw)`;
      paint(tile, html`<span class="v">–</span>`);
      h._world.appendChild(tile);
      this.markers.push({ it, t: tile, v: one(tile, ".v"), ph: null });
      return;
    }
    const tile = own(document.createElement("div"));
    tile.className += " tmp app ev";
    tile.setAttribute("role", "button");
    tile.tabIndex = 0;
    h._at(tile, it.at, it.compact_at);
    paint(
      tile,
      html`<div class="main"><span class="ai"></span><span class="v">–</span></div><div class="sub"><span class="ph"></span></div>`,
    );
    h.icons.draw(one(tile, ".ai"), icon ?? h.icons.of("car"));
    onEnter(tile, open);
    h._world.appendChild(tile);
    this.markers.push({ it, t: tile, v: one(tile, ".v"), ph: one(tile, ".ph") });
  }

  /** The charger's status light: its colour, and what it says. */
  light(): Light {
    return chargerLight(this.chargerNow(), this.states, (id) => this.#house._fmt(id));
  }

  /** Draws every marker as Home Assistant's state is now. */
  draw(): void {
    const h = this.#house;
    const ev = h._config.ev;
    if (!ev) return;
    for (const { it, t: tile, v, ph } of this.markers) {
      if (it.show === "car" || !ph) {
        const c = this.car(it.car);
        if (!c) continue;
        const n = this.carNow(c);
        v.textContent = Number.isFinite(n.bat) ? String(Math.round(n.bat)) + " %" : "–";
        if (it.style === "roof" || !ph) {
          const b = n.bat;
          tile.className =
            tile.className.replace(/\s*\b(lo|vlo|chg|na)\b/g, "") +
            (!Number.isFinite(b)
              ? " na"
              : n.charging
                ? " chg"
                : b < 20
                  ? " vlo"
                  : b < 40
                    ? " lo"
                    : "");
          tile.title = [c.name ?? "", v.textContent].map(String).join(" · ");
          continue;
        }
        ph.textContent = n.charging
          ? `⚡ ${Number.isFinite(n.pw) ? n.pw.toFixed(1) + " kW" : t("chargerCharging")}`
          : Number.isFinite(n.range)
            ? String(Math.round(n.range)) + " km"
            : "";
        tile.classList.toggle("running", n.charging);
        tile.classList.toggle("done", !n.charging && n.plug);
        tile.classList.toggle("unavailable", !Number.isFinite(n.bat));
        tile.title = [c.name, v.textContent, ph.textContent].filter(Boolean).join(" · ");
      } else {
        const L = this.light();
        v.textContent = L.text;
        ph.textContent = L.sub;
        ph.hidden = !L.sub;
        tile.className = tile.className.replace(/\s*\bs-\w+/g, "") + " s-" + L.k;
        if (it.idle) {
          // idle: none is no words (the ring says it), prices the next 24 hours' prices as tiny bars
          const sp = L.k === "idle" && it.idle === "prices" ? this.prices.spark() : null;
          const lab = one(tile, ".evlab");
          const old = lab.querySelector(".evspk");
          if (sp) {
            if (old?.outerHTML !== sp.outerHTML) {
              old?.remove();
              lab.append(sp);
            }
          } else old?.remove();
          lab.classList.toggle("spark", !!sp);
          tile.classList.toggle("nolab", L.k === "idle" && !sp);
          if (h.rooms.current)
            requestAnimationFrame(() => {
              h._labFlip();
            });
        }
        if (it.only_active) {
          // only while something goes on at the charger itself; words only for a fault
          const bad = L.k === "err" || L.k === "off";
          tile.classList.toggle("quiet", !bad && (L.k === "idle" || L.k === "done"));
          tile.classList.toggle("nolab", !bad);
        }
        tile.title = [
          nonEmpty(it.name) ?? nonEmpty(ev.charger?.name) ?? t("evCharger"),
          v.textContent,
          ph.textContent,
        ]
          .filter(Boolean)
          .join(" · ");
      }
    }
  }

  /** The charging window, as the YAML shapes it. */
  window(): WindowConfig {
    const ev = this.#house._config.ev;
    return ev ? chargingWindow(ev, this.#house._config.windows) : readWindow({});
  }

  /** Opens the charging window on a tab: the charger, or a car by its place. */
  async sheet(start: unknown): Promise<void> {
    const h = this.#house;
    if (!h._config.ev) return;
    const w = this.window();
    const m = await h.windows.content();
    m.openWindow(h, "charging", w, null, {
      tab: start,
      key: (k) => `ev:${String(k)}`,
      cls: "evx",
    });
  }

  /** The parts the charging window is built of, for any window. */
  parts(): EvParts {
    const h = this.#house;
    // without ev: only the price chart
    const P =
      (f: PartFn, always = false): PartFn =>
      (c, el, x) =>
        h._config.ev || always ? f(c, el, x) : null;
    const car = (x: unknown): readonly [Yaml | undefined, number] =>
      carOf(h._config.ev?.cars ?? [], x);
    const partCar: PartFn = (_c, el, x) => {
      const [k, i] = car(x.car ?? 0);
      return k ? this.cars.pane(el, k, i) : null;
    };
    return {
      heroes: { charger: P((c, el) => this.charger.hero(c, el)), car: partCar },
      blocks: {
        charger_session: P((c, el) => this.charger.session(c, el)),
        prices: P((c, el, x) => this.charger.prices(c, el, x), true),
        charge_mode: P((c, el) => this.charger.mode(c, el)),
        charging_cost: P((c, el) => this.charger.cost(c, el)),
        charger_settings: P((c, el) => this.charger.settings(c, el)),
        charger_more: P((c, el) => this.charger.more(c, el)),
        car: partCar,
      },
      badges: {
        charger: () => {
          const n = this.chargerNow();
          return [
            n.charging ? "on" : n.connected ? "mid" : "",
            n.charging ? (n.w / 1000).toFixed(1) + " kW" : "",
          ];
        },
        car: (_c, tile) => {
          const [k] = car(tile.car ?? 0);
          if (!k) return null;
          const n = this.carNow(k);
          return [
            n.charging ? "on" : n.plug ? "mid" : "",
            Number.isFinite(n.bat) ? String(Math.round(n.bat)) + " %" : "",
          ];
        },
      },
    } satisfies EvParts;
  }

  /** Adds a tile of a label, a value and a line under it; gives what sets them again. */
  tile(
    host: HTMLElement,
    label: string,
    value?: string,
    sub?: string,
    id?: string | null,
    cls?: string,
  ): (v?: string, s?: string, c?: string) => void {
    const h = this.#house;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "evt" + (cls ? " " + cls : "");
    paint(b, html`<small></small><b></b><span></span>`);
    one(b, "small").textContent = label;
    if (id)
      b.addEventListener("click", () => {
        h._moreInfo(id);
      });
    host.appendChild(b);
    const set = (v?: string, s?: string, c?: string): void => {
      one(b, "b").textContent = v === undefined || v === "" ? "–" : v;
      one(b, "span").textContent = s ?? "";
      if (c !== undefined) b.className = "evt" + (c ? " " + c : "");
    };
    set(value, sub);
    return set;
  }

  /** Whether a lock or a cable lock is open, or null when it says neither. */
  unlocked(id: string): boolean | null {
    return unlocked(this.states, id);
  }

  /** An entity's value as a row shows it, by the kind of value it is. */
  value(id: string, kind?: unknown): string | null {
    const h = this.#house;
    return valueText(id, kind, {
      states: this.states,
      lang: this.lang,
      formats: !!h._hass?.formatEntityState,
      fmt: (x) => h._fmt(x),
      now: Date.now(),
    });
  }
}
