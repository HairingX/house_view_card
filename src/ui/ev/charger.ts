/**
 * The charger and the cars on the house: their markers, what they are doing, what charging
 * needs, and the charging window they open.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { attrStr } from "../../core/hass.ts";
import type { Yaml } from "../../core/values.ts";
import { nonEmpty, num, str } from "../../core/values.ts";
import {
  capacity,
  carAt,
  carNow,
  carOf,
  chargerKind,
  chargerLight,
  chargerNow,
  chargingWindow,
  duration,
  evIn,
  kwhOf,
  kwhWrite,
  minutesLeft,
  minutesOf,
  minutesWrite,
  plan,
  planCar,
  scalar,
  readyTarget,
  stateOf,
  unlocked,
  valueText,
} from "../../model/ev.ts";
import type { States } from "../../model/ev.ts";
import { readWindow } from "../../config/windows.ts";
import { HouseView } from "../card.ts";
import { paint } from "../lit.ts";
import * as windows from "../windows.ts";
import { one } from "./dom.ts";
import type { EvParts, PartFn } from "./types.ts";

/** Home Assistant's states, or none before it has given them. */
export function statesOf(card: HouseView): States {
  return card._hass?.states ?? {};
}

/** The user's language, for numbers and times; the browser's when the profile gives none. */
export function langOf(card: HouseView): Intl.LocalesArgument {
  return nonEmpty(card._hass?.locale?.language) ?? [];
}

function onEnter(el: HTMLElement, open: () => void): void {
  el.addEventListener("click", open);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") open();
  });
}

const methods: Pick<
  HouseView,
  | "_evCar"
  | "_carNow"
  | "_chgNow"
  | "_evIn"
  | "_evKind"
  | "_evMin"
  | "_evSetMin"
  | "_evKwh"
  | "_evSetKwh"
  | "_evPlanCar"
  | "_evCap"
  | "_evTarget"
  | "_evPlan"
  | "_minLeft"
  | "_dur"
  | "_buildEv"
  | "_evLight"
  | "_drawEvs"
  | "_evWindow"
  | "_win"
  | "_evSheet"
  | "_evParts"
  | "_evTile"
  | "_unlocked"
  | "_evVal"
  | "_carImage"
> &
  ThisType<HouseView> = {
  _evCar(i) {
    return carAt(this._config.ev?.cars ?? [], i);
  },

  _carNow(c) {
    return carNow(statesOf(this), c, Date.now());
  },

  _chgNow() {
    return chargerNow(statesOf(this), this._config.ev?.charger ?? {});
  },

  _evIn(words, v, re) {
    return evIn(words, v, re);
  },

  _evKind(g, st) {
    return chargerKind(g, st);
  },

  _evMin(id) {
    return minutesOf(stateOf(statesOf(this), id));
  },

  _evSetMin(id, min) {
    const key = nonEmpty(id);
    if (key === null) return;
    const [domain, service, data] = minutesWrite(key, min, this._st(key));
    this._svc(domain, service, data);
  },

  _evKwh(id) {
    return kwhOf(statesOf(this), id);
  },

  _evSetKwh(id, kwh) {
    const key = nonEmpty(id);
    if (key === null) return;
    const [domain, service, data] = kwhWrite(key, kwh, this._st(key));
    this._svc(domain, service, data);
  },

  _evPlanCar() {
    return planCar(statesOf(this), this._config.ev?.cars ?? [], this._evPC, Date.now());
  },

  _evCap(c, n) {
    return capacity(statesOf(this), c, n ?? this._carNow(c));
  },

  _evTarget(c, n) {
    return readyTarget(statesOf(this), this._config.ev?.charger ?? {}, n ?? this._carNow(c));
  },

  _evPlan(target) {
    return plan(statesOf(this), this._config.ev, this._evPC, target, Date.now());
  },

  _minLeft(id) {
    return minutesLeft(stateOf(statesOf(this), id), Date.now());
  },

  _dur(min) {
    return duration(min);
  },

  _buildEv(it, own) {
    const open = (): void => {
      void this._evSheet(it.show === "car" ? it.car : "charger");
    };
    const icon = nonEmpty(it.icon);
    if (it.show === "charger") {
      // the status light as a ring at the charger, what it means in a label up on the wall
      const t = own(document.createElement("div"));
      t.className += " ent d-icon evc";
      t.setAttribute("role", "button");
      t.tabIndex = 0;
      this._at(t, it.at, it.compact_at);
      const side =
        it.label_position === "left" ||
        it.label_position === "right" ||
        it.label_position === "down"
          ? it.label_position
          : "up";
      paint(
        t,
        html`<span class="ai"></span><div class="evlab ${side}"><i></i><b></b><small></small></div>`,
      );
      this._icon(one(t, ".ai"), icon ?? this._ic("charger"));
      onEnter(t, open);
      this._world.appendChild(t);
      this._evs.push({ it, t, v: one(t, ".evlab b"), ph: one(t, ".evlab small") });
      return;
    }
    if (it.style === "roof") {
      // lying in the roof's plane, along the car: heading is its direction in the house, degrees from +x
      const t = own(document.createElement("div"));
      t.className += " evroof";
      this._at(t, it.at, it.compact_at);
      const P = this._m.projection ?? { ux: 1, uy: 0, vx: 0, vy: -1 };
      const W = this._m.width;
      const H = this._m.height;
      const h = ((num(it.heading) ?? 0) * Math.PI) / 180;
      const scr = (dx: number, dy: number): [number, number] => [
        (P.ux * dx + P.uy * dy) * W,
        (P.vx * dx + P.vy * dy) * H,
      ];
      let ex = scr(Math.cos(h), Math.sin(h));
      let ey = scr(Math.sin(h), -Math.cos(h));
      if (ex[0] < 0) {
        // reads left to right
        ex = [-ex[0], -ex[1]];
        ey = [-ey[0], -ey[1]];
      }
      const L = Math.hypot(...ex);
      const m = [ex[0] / L, ex[1] / L, ey[0] / L, ey[1] / L].map((v) => v.toFixed(4));
      t.style.transform = `matrix(${m.join(", ")}, 0, 0) translate(-50%, -50%)`;
      // its size in metres on the roof, but never too small to read on a phone
      t.style.fontSize = `max(9px, ${((((num(it.size) === undefined || it.size === 0 ? 0.55 : Number(it.size)) * L) / W) * 100).toFixed(3)}cqw)`;
      paint(t, html`<span class="v">–</span>`);
      this._world.appendChild(t);
      this._evs.push({ it, t, v: one(t, ".v"), ph: null });
      return;
    }
    const t = own(document.createElement("div"));
    t.className += " tmp app ev";
    t.setAttribute("role", "button");
    t.tabIndex = 0;
    this._at(t, it.at, it.compact_at);
    paint(
      t,
      html`<div class="main"><span class="ai"></span><span class="v">–</span></div><div class="sub"><span class="ph"></span></div>`,
    );
    this._icon(one(t, ".ai"), icon ?? this._ic("car"));
    onEnter(t, open);
    this._world.appendChild(t);
    this._evs.push({ it, t, v: one(t, ".v"), ph: one(t, ".ph") });
  },

  _evLight() {
    return chargerLight(this._chgNow(), statesOf(this), (id) => this._fmt(id));
  },

  _drawEvs() {
    const ev = this._config.ev;
    if (!ev) return;
    for (const { it, t, v, ph } of this._evs) {
      if (it.show === "car" || !ph) {
        const c = this._evCar(it.car);
        if (!c) continue;
        const n = this._carNow(c);
        v.textContent = Number.isFinite(n.bat) ? String(Math.round(n.bat)) + " %" : "–";
        if (it.style === "roof" || !ph) {
          const b = n.bat;
          t.className =
            t.className.replace(/\s*\b(lo|vlo|chg|na)\b/g, "") +
            (!Number.isFinite(b)
              ? " na"
              : n.charging
                ? " chg"
                : b < 20
                  ? " vlo"
                  : b < 40
                    ? " lo"
                    : "");
          t.title = [c.name ?? "", v.textContent].map(String).join(" · ");
          continue;
        }
        ph.textContent = n.charging
          ? `⚡ ${Number.isFinite(n.pw) ? n.pw.toFixed(1) + " kW" : "Charging"}`
          : Number.isFinite(n.range)
            ? String(Math.round(n.range)) + " km"
            : "";
        t.classList.toggle("running", n.charging);
        t.classList.toggle("done", !n.charging && n.plug);
        t.classList.toggle("unavailable", !Number.isFinite(n.bat));
        t.title = [c.name, v.textContent, ph.textContent].filter(Boolean).join(" · ");
      } else {
        const L = this._evLight();
        v.textContent = L.text;
        ph.textContent = L.sub;
        ph.hidden = !L.sub;
        t.className = t.className.replace(/\s*\bs-\w+/g, "") + " s-" + L.k;
        if (it.idle) {
          // idle: none is no words (the ring says it), prices the next 24 hours' prices as tiny bars
          const sp = L.k === "idle" && it.idle === "prices" ? this._evSpark() : null;
          const lab = one(t, ".evlab");
          const old = lab.querySelector(".evspk");
          if (sp) {
            if (old?.outerHTML !== sp.outerHTML) {
              old?.remove();
              lab.append(sp);
            }
          } else old?.remove();
          lab.classList.toggle("spark", !!sp);
          t.classList.toggle("nolab", L.k === "idle" && !sp);
          if (this.rooms.current)
            requestAnimationFrame(() => {
              this._labFlip();
            });
        }
        if (it.only_active) {
          // only while something goes on at the charger itself; words only for a fault
          const bad = L.k === "err" || L.k === "off";
          t.classList.toggle("quiet", !bad && (L.k === "idle" || L.k === "done"));
          t.classList.toggle("nolab", !bad);
        }
        t.title = [
          nonEmpty(it.name) ?? nonEmpty(ev.charger?.name) ?? "Charger",
          v.textContent,
          ph.textContent,
        ]
          .filter(Boolean)
          .join(" · ");
      }
    }
  },

  _evWindow() {
    const ev = this._config.ev;
    return ev ? chargingWindow(ev, this._config.windows) : readWindow({});
  },

  _win() {
    if (!this._winMod) {
      this._winMod = windows;
      windows.registerParts(this._evParts());
    }
    return Promise.resolve(this._winMod);
  },

  async _evSheet(start) {
    if (!this._config.ev) return;
    const w = this._evWindow();
    const m = await this._win();
    m.openWindow(this, "charging", w, null, {
      tab: start,
      key: (k) => `ev:${String(k)}`,
      cls: "evx",
    });
  },

  _evParts() {
    // the parts of the charging window, for any window: without ev: only the price chart
    const P =
      (f: PartFn, always = false): PartFn =>
      (c, el, x) =>
        this._config.ev || always ? f(c, el, x) : null;
    const car = (x: unknown): readonly [Yaml | undefined, number] =>
      carOf(this._config.ev?.cars ?? [], x);
    const partCar: PartFn = (_c, el, x) => {
      const [k, i] = car(x.car ?? 0);
      return k ? this._evCarPane(el, k, i) : null;
    };
    return {
      heroes: { charger: P((c, el) => this._evPartCharger(c, el)), car: partCar },
      blocks: {
        charger_session: P((c, el) => this._evPartSession(c, el)),
        prices: P((c, el, x) => this._evPartPrices(c, el, x), true),
        charge_mode: P((c, el) => this._evPartMode(c, el)),
        charging_cost: P((c, el) => this._evPartCost(c, el)),
        charger_settings: P((c, el) => this._evPartSettings(c, el)),
        charger_more: P((c, el) => this._evPartMore(c, el)),
        car: partCar,
      },
      badges: {
        charger: () => {
          const n = this._chgNow();
          return [
            n.charging ? "on" : n.connected ? "mid" : "",
            n.charging ? (n.w / 1000).toFixed(1) + " kW" : "",
          ];
        },
        car: (_c, t) => {
          const [k] = car(t.car ?? 0);
          if (!k) return null;
          const n = this._carNow(k);
          return [
            n.charging ? "on" : n.plug ? "mid" : "",
            Number.isFinite(n.bat) ? String(Math.round(n.bat)) + " %" : "",
          ];
        },
      },
    } satisfies EvParts;
  },

  _evTile(host, label, value, sub, id, cls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "evt" + (cls ? " " + cls : "");
    paint(b, html`<small></small><b></b><span></span>`);
    one(b, "small").textContent = label;
    if (id)
      b.addEventListener("click", () => {
        this._moreInfo(id);
      });
    host.appendChild(b);
    const set = (v?: string, s?: string, c?: string): void => {
      one(b, "b").textContent = v === undefined || v === "" ? "–" : v;
      one(b, "span").textContent = s ?? "";
      if (c !== undefined) b.className = "evt" + (c ? " " + c : "");
    };
    set(value, sub);
    return set;
  },

  _unlocked(id) {
    return unlocked(statesOf(this), id);
  },

  _evVal(id, kind) {
    return valueText(id, kind, {
      states: statesOf(this),
      lang: langOf(this),
      formats: !!this._hass?.formatEntityState,
      fmt: (x) => this._fmt(x),
      now: Date.now(),
    });
  },

  _carImage(c) {
    // an image entity (or any entity with a picture), a URL or path, or an icon, shown large instead
    if (!c.image || this._picOf(c.image) === "icon") return null;
    const kind = this._picOf(c.image);
    if (kind === "url") return scalar(c.image);
    if (kind === "brand") return this._brandSrc(c.image) || null;
    return nonEmpty(attrStr(this._st(str(c.image)), "entity_picture"));
  },
};

Object.assign(HouseView.prototype, methods);
