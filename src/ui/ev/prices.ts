/**
 * Electricity prices in the card: the chart with its cheapest window, and the tiny bars the
 * charger's label shows while it is idle.
 *
 * @packageDocumentation
 */

import { html, nothing, svg } from "lit";
import type { SVGTemplateResult } from "lit";
import { attr } from "../../core/hass.ts";
import { nonEmpty, str, type Yaml } from "../../core/values.ts";
import {
  cheapest,
  hoursNeeded,
  priceSeries,
  priceText,
  priceTicks,
  priceUnit,
} from "../../model/prices.ts";
import type { Cheapest, PricePoint } from "../../model/prices.ts";
import type { HouseView } from "../card.ts";
import { nodes, paint } from "../lit.ts";
import type { Ev } from "./charger.ts";
import { all, one, oneOf } from "./dom.ts";
import { t } from "../../core/i18n.ts";

const HOUR = 3600e3;

function hh(t: number): string {
  return String(new Date(t).getHours()).padStart(2, "0");
}

/** The electricity prices: the chart with its cheapest window, and the charger's tiny bars. */
export class Prices {
  readonly #house: HouseView;
  readonly #ev: Ev;

  constructor(house: HouseView, ev: Ev) {
    this.#house = house;
    this.#ev = ev;
  }

  /** A price in its unit, in the user's language; empty for no price. */
  text(v: number, given?: Yaml): string {
    const h = this.#house;
    if (!Number.isFinite(v)) return "";
    const cfg = given ?? h._config.ev?.prices ?? {};
    const st = h._st(str(cfg.entity));
    return priceText(v, priceUnit(cfg.unit, attr(st, "unit_of_measurement")), this.#ev.lang);
  }

  /** The cheapest hours in a row for what the planned car needs, before it must be ready. */
  cheapest(points: readonly PricePoint[], fcOn = true): Cheapest {
    const plan = this.#ev.plan();
    const L = hoursNeeded(plan);
    const dl = plan?.deadline ?? Infinity;
    return { plan, L, dl, best: cheapest(points, L, dl, Date.now(), fcOn) };
  }

  /** The next day's prices as tiny bars, the cheapest window marked; null with too few. */
  spark(): HTMLElement | null {
    const h = this.#house;
    const st = h._st(str(h._config.ev?.prices?.entity));
    if (!st) return null;
    const h0 = Math.floor(Date.now() / HOUR) * HOUR;
    const series = priceSeries(st);
    const next = series.filter((e) => e.t >= h0 && e.t < h0 + 24 * HOUR);
    if (next.length < 6) return null;
    const { L, best } = this.cheapest(series);
    const ps = next.map((e) => e.p);
    const lo = Math.min(0, ...ps);
    const hi = Math.max(...ps) || 1;
    const bw = 3;
    const gap = 1;
    const Hh = 16;
    const W = next.length * (bw + gap) - gap;
    const bars = next.map((e, i) => {
      const h = Math.max(2, ((e.p - lo) / (hi - lo || 1)) * Hh);
      const cls =
        best && e.t >= best.t && e.t < best.t + L * HOUR ? "w" : i === 0 ? "n" : e.fc ? "f" : "";
      return svg`<rect x="${i * (bw + gap)}" y="${(Hh - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx=".8" class="${cls}"/>`;
    });
    // the cheapest window's hours right under its green bars, and its average price
    let tag: unknown = nothing;
    if (best) {
      const i0 = Math.round((best.t - h0) / HOUR);
      const txt = `${hh(best.t)}–${hh(best.t + L * HOUR)} · ${this.text(best.m)}`;
      const cx = (i0 + L / 2) * (bw + gap) - gap / 2;
      const tw = Math.min(W, txt.length * 5.6);
      const x = Math.max(0, Math.min(W - tw, cx - tw / 2));
      if (i0 >= 0 && i0 < next.length)
        tag = html`<span class="evwin" style="left:${x.toFixed(0)}px;width:${tw.toFixed(0)}px">${txt}</span>`;
    }
    const frag = nodes(
      html`<div class="evspk" style="width:${W}px"><svg class="evspark" viewBox="0 0 ${W} ${Hh}" style="width:${W}px;height:${Hh}px">${bars}</svg>${tag}</div>`,
    );
    return one(frag, ".evspk");
  }

  /**
   * Draws the price chart in an element, with the cheapest window for the planned car unless
   * told not to; gives what draws it again.
   */
  chart(host: HTMLElement, onCar?: () => void, given?: Yaml, withCheapest = true): () => void {
    const h = this.#house;
    const cfg = given ?? h._config.ev?.prices ?? {};
    const cars = withCheapest ? (h._config.ev?.cars ?? []) : [];
    const el = document.createElement("div");
    el.className = "evprice";
    host.appendChild(el);
    paint(
      el,
      html`<div class="ph"><div><small>${t("electricityNow")}</small><b class="now"></b></div><div class="cheap"></div></div>
      <div class="pcar" hidden><small>${t("planFor")}</small><div class="cs"></div></div>
      <div class="pwrap"><svg class="pchart" viewBox="0 0 520 120"></svg><div class="scrub" hidden><i></i><span></span></div></div>
      <div class="pleg"><span><i class="r"></i>${t("price")}</span><button type="button" class="fct"><i class="f"></i>${t("forecast")}</button><span class="clg"><i class="c"></i>${t("cheapestWindow")}</span><span class="dlg" hidden><i class="d"></i>${t("readyBy")}</span><small class="hint">${t("dragChart")}</small></div>`,
    );
    one(el, ".clg").hidden = !withCheapest;
    if (!withCheapest) one(el, ".cheap").hidden = true;
    const chart = oneOf(el, "svg", SVGSVGElement);
    const wrap = one(el, ".pwrap");
    const scrub = one(el, ".scrub");
    const fct = one(el, ".fct");
    const cs = one(el, ".cs");
    let key = "";
    let geo: {
      t0: number;
      t1: number;
      ser: PricePoint[];
      unit: string;
      G: number;
    } | null = null;
    let fcOn = h._pref("forecast") !== "0";
    let hideT: ReturnType<typeof setTimeout> | undefined;
    const lang = (): Intl.LocalesArgument => this.#ev.lang;
    const redraw = (): void => {
      key = "";
      draw();
    };
    fct.addEventListener("click", () => {
      fcOn = !fcOn;
      h._pref("forecast", fcOn ? "1" : "0");
      redraw();
    });
    // which car the cheapest window is for: only asked when there is more than one
    if (cars.length > 1) {
      one(el, ".pcar").hidden = false;
      cars.forEach((c, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.i = String(i);
        b.textContent = nonEmpty(c.name) ?? t("carN", { n: i + 1 });
        b.addEventListener("click", () => {
          this.#ev.planFor = i;
          redraw();
          onCar?.();
        });
        cs.appendChild(b);
      });
    }
    // drag (or hover) across the chart: the hour under the finger, its price
    const at = (e: PointerEvent): void => {
      if (!geo) return;
      const r = wrap.getBoundingClientRect();
      const x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
      const when = geo.t0 + ((x - geo.G) / (r.width - geo.G)) * (geo.t1 - geo.t0);
      const p = geo.ser.find((s) => when >= s.t && when < s.t + HOUR);
      if (!p) return;
      const cx = geo.G + ((p.t + 1800e3 - geo.t0) / (geo.t1 - geo.t0)) * (r.width - geo.G);
      const d = new Date(p.t);
      scrub.hidden = false;
      scrub.style.setProperty("--x", String(cx) + "px");
      one(scrub, "i").style.left = String(cx) + "px";
      const tip = one(scrub, "span");
      const time = (v: Date): string =>
        v.toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
      paint(
        tip,
        html`<div><b>${p.p.toFixed(2)}</b> ${geo.unit}</div><small>${d.toLocaleDateString(lang(), { weekday: "short" })} ${time(d)}–${time(new Date(p.t + HOUR))}${p.fc ? ` · ${t("forecast").toLowerCase()}` : ""}</small>`,
      );
      const w = tip.offsetWidth;
      tip.style.left = String(Math.min(Math.max(cx - w / 2, 0), r.width - w)) + "px";
    };
    wrap.addEventListener("pointerdown", (e) => {
      clearTimeout(hideT);
      if (e.pointerType !== "mouse") wrap.setPointerCapture(e.pointerId);
      at(e);
    });
    wrap.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" || wrap.hasPointerCapture(e.pointerId)) at(e);
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerType === "mouse") scrub.hidden = true;
      else
        hideT = setTimeout(() => {
          scrub.hidden = true;
        }, 1800);
    };
    wrap.addEventListener("pointerup", end);
    wrap.addEventListener("pointercancel", end);
    wrap.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") scrub.hidden = true;
    });
    const draw = (): void => {
      const st = h._st(str(cfg.entity));
      const unit = priceUnit(cfg.unit, attr(st, "unit_of_measurement"));
      const now = Date.now();
      const midnight = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
      const points = priceSeries(st).filter((e) => e.t >= midnight);
      const hasFc = points.some((e) => e.fc);
      const ser = fcOn ? points : points.filter((e) => !e.fc);
      fct.hidden = !hasFc;
      fct.classList.toggle("on", fcOn);
      const cur = parseFloat(String(st?.state));
      const ps = ser.map((e) => e.p).sort((a, b) => a - b);
      const q = (f: number): number =>
        Number(ps[Math.min(ps.length - 1, Math.floor(ps.length * f))]);
      const lvl = (p: number): string =>
        !ps.length ? "" : p <= q(0.33) ? "lo" : p >= q(0.66) ? "hi" : "mid";
      el.hidden = !st || !Number.isFinite(cur);
      const nowEl = one(el, ".now");
      paint(nowEl, Number.isFinite(cur) ? html`${cur.toFixed(2)}<small> ${unit}</small>` : "–");
      nowEl.className = "now " + lvl(cur);
      const pi = this.#ev.planCar();
      for (const b of all(cs, "button")) b.classList.toggle("cur", Number(b.dataset.i) === pi);
      // the cheapest hours in a row for what the car needs, before the ready time
      const { plan, L, dl, best } = withCheapest
        ? this.cheapest(points, fcOn)
        : { plan: null, L: undefined, dl: undefined, best: undefined };
      const hm = (at: number): string =>
        new Date(at).toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
      const day = (at: number): string => {
        const d = new Date(at);
        const td = new Date();
        const dd = Math.round((new Date(d).setHours(0, 0, 0, 0) - td.setHours(0, 0, 0, 0)) / 864e5);
        return dd === 0
          ? t("today")
          : dd === 1
            ? t("tomorrow")
            : d.toLocaleDateString(lang(), { weekday: "short" });
      };
      const carName = nonEmpty(plan?.car.name);
      const who = cars.length > 1 && plan?.car ? `${carName ?? t("theCarLower")}: ` : "";
      const need =
        plan && Number.isFinite(plan.need) && plan.need > 0.05
          ? `${plan.gross.toFixed(1)} kWh · ${t("hours", { h: String(L) })}`
          : t("hours", { h: String(L) });
      // what it is worked out from: the car's battery and where it charges to
      const basis =
        plan && Number.isFinite(plan.bat) && Number.isFinite(plan.to) && plan.to > plan.bat
          ? ` · ${carName ?? t("theCarLower")} ${String(Math.round(plan.bat))}\u00a0→\u00a0${String(Math.round(plan.to))}\u00a0%`
          : "";
      const hours = L ?? 0;
      paint(
        one(el, ".cheap"),
        best
          ? html`<small>${t("cheapestFor", { what: who + need })}${plan?.deadline ? " " + t("beforeTime", { time: hm(plan.deadline) }) : ""}${best.fc ? " " + t("forecastNote") : ""}</small><b>${day(best.t)} ${hm(best.t)}–${hm(best.t + hours * HOUR)}</b><span>${t("average", { price: this.text(best.m, cfg) })}${basis}</span>`
          : plan && Number.isFinite(plan.need) && plan.need <= 0.05
            ? html`<small>${t("cheapestWindow")}</small><b>${t("atItsLimit", { car: carName ?? t("theCar") })}</b>`
            : nothing,
      );
      const k =
        ser.map((e) => String(e.t) + ":" + e.p.toFixed(3)).join(",") +
        "|" +
        String(Math.floor(now / 600e3)) +
        "|" +
        String(L) +
        "|" +
        String(dl) +
        "|" +
        String(best ? best.t : 0) +
        "|" +
        String(Math.round(chart.getBoundingClientRect().width));
      const first = ser[0];
      const last = ser[ser.length - 1];
      if (k === key || !first || !last) return;
      key = k;
      scrub.hidden = true;
      const W = Math.max(240, Math.round(chart.getBoundingClientRect().width) || 520);
      const H = 120;
      const top = 8;
      const bot = 18;
      chart.setAttribute("viewBox", `0 0 ${String(W)} ${String(H)}`);
      const t0 = first.t;
      const t1 = last.t + HOUR;
      const pmax = Math.max(...ps) * 1.05;
      const pmin = Math.min(0, ...ps.slice(0, 1));
      // a few round levels, so øre, kroner or tens of kroner are plain to see
      const { dec, ticks } = priceTicks(pmin, pmax);
      const levels = ticks.map((v) => ({ v, label: `${v.toFixed(dec)} ${unit}`.trim() }));
      // room on the left for the price scale
      const G = Math.max(30, Math.ceil(Math.max(...levels.map((l) => l.label.length)) * 5.8) + 8);
      geo = { t0, t1, ser, unit, G };
      const X = (t: number): number => G + ((t - t0) / (t1 - t0)) * (W - G);
      const Y = (p: number): number =>
        top + (1 - (p - pmin) / (pmax - pmin || 1)) * (H - top - bot);
      const y0 = Y(Math.max(0, pmin));
      const step = (pts: readonly PricePoint[]): string =>
        pts
          .map(
            (e, i) =>
              `${i ? "L" : "M"}${X(e.t).toFixed(1)},${Y(e.p).toFixed(1)}H${X(e.t + HOUR).toFixed(1)}`,
          )
          .join("");
      const real = ser.filter((e) => !e.fc);
      const fc = ser.filter((e) => e.fc);
      const g: SVGTemplateResult[] = [];
      const yt: SVGTemplateResult[] = [];
      for (const { v, label } of levels) {
        const y = Y(v);
        g.push(
          svg`<path d="M${G},${y.toFixed(1)}H${W}" class="${Math.abs(v) < 1e-9 ? "yz" : "yg"}"/>`,
        );
        yt.push(svg`<text x="${G - 6}" y="${(y + 3.5).toFixed(1)}" class="yl">${label}</text>`);
      }
      for (let d = new Date(t0); d.getTime() < t1; d.setDate(d.getDate() + 1)) {
        d.setHours(0, 0, 0, 0);
        const x = X(d.getTime());
        if (x < 0) continue;
        g.push(
          svg`<path d="M${x.toFixed(1)},${top}V${H - bot}" class="day"/><text x="${(x + 3).toFixed(1)}" y="${H - 5}" class="dl">${d.toLocaleDateString(lang(), { weekday: "short" })}</text>`,
        );
      }
      if (best)
        g.push(
          svg`<rect x="${X(best.t).toFixed(1)}" y="${top}" width="${(X(best.t + hours * HOUR) - X(best.t)).toFixed(1)}" height="${H - top - bot}" class="win"/>`,
        );
      const deadline = plan?.deadline;
      const dlOn = !!deadline && deadline < t1;
      one(el, ".dlg").hidden = !dlOn;
      if (deadline && dlOn)
        g.push(svg`<path d="M${X(deadline).toFixed(1)},${top - 4}V${H - bot}" class="dll"/>`);
      const r0 = real[0];
      if (r0)
        g.push(
          svg`<path d="${step(real)}V${y0}H${X(r0.t)}Z" class="ra"/><path d="${step(real)}" class="rl"/>`,
        );
      const f0 = fc[0];
      if (f0)
        g.push(
          svg`<path d="${step(fc)}V${y0}H${X(f0.t)}Z" class="fa"/><path d="${step(fc)}" class="fl2"/>`,
        );
      if (now > t0 && now < t1)
        g.push(svg`<path d="M${X(now).toFixed(1)},${top - 4}V${H - bot}" class="nowl"/>`);
      paint(
        chart,
        svg`<defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b" stop-opacity=".55"/><stop offset="1" stop-color="#4ade80" stop-opacity=".12"/></linearGradient></defs>${g}${yt}`,
      );
    };
    return draw;
  }
}
