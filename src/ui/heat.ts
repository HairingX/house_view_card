/**
 * The heating history's panel and the heat map over the house: each room coloured by its share,
 * its numbers where its temperature usually is; the panel lists the rooms and, for one room, its
 * course over the period. It only shows data: what to make of it is left to the reader.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { attr, type HassMessage } from "../core/hass.ts";
import { list, nonEmpty, str, yaml, type Point, type Yaml } from "../core/values.ts";
import type { ClimateItem } from "../config/card.ts";
import {
  DAY,
  HINT,
  HOUR,
  METRICS,
  PERIODS,
  avg,
  deg,
  hasLimited,
  heatFmt,
  heatIds,
  heatQueries,
  heatRange,
  heatResult,
  heatScale,
  heatValue,
  hrs,
  isMetric,
  isPeriod,
  pct,
  rangeLabel,
  type HeatIds,
  type HeatRange,
  type HeatResult,
  type HeatRow,
  type Metric,
  type Period,
} from "../model/heat.ts";
import type { HouseView } from "./card.ts";
import { paint } from "./lit.ts";
import type { Room } from "./types.ts";
import { warn } from "../core/log.ts";
import { t, type TextKey } from "../core/i18n.ts";

const STYLE = `
.hpanel { box-sizing: border-box; position: absolute; z-index: 8; pointer-events: auto; display: flex; flex-direction: column; gap: 10px; color: var(--hv-text); background: #10161fd9; border: 1px solid #ffffff2e;
  box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); padding: 14px 16px; font: 500 14px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); }
/* a column at the side, from under the tabs to above its button: the house takes the rest of the screen */
.hpanel.pop { left: 12px; top: var(--htop, 84px); bottom: 84px; width: 470px; border-radius: 22px; animation: hpop .18s ease-out; }
.hpanel.hsheet { left: 0; right: 0; bottom: 0; border-radius: 22px 22px 0 0; animation: hup .2s ease-out; }
@keyframes hpop { from { opacity: 0; transform: translateY(8px); } } @keyframes hup { from { transform: translateY(40%); opacity: 0; } }
.hpanel .hhead { display: flex; flex-direction: column; gap: 10px; }
.hpanel .hh { display: flex; align-items: center; gap: 6px; } .hpanel .hh b { font-size: 17px; font-weight: 600; } .hpanel .hh .hr { color: var(--hv-text2); margin-left: 4px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpanel button { font: inherit; color: inherit; cursor: pointer; }
.hpanel .ib { width: 48px; height: 48px; flex: none; border-radius: 50%; border: 1px solid #ffffff24; background: #ffffff12; display: grid; place-items: center; padding: 0; }
.hpanel .ib:disabled { opacity: .35; cursor: default; } .hpanel .ib svg { width: 24px; height: 24px; }
.hpanel .seg { display: flex; gap: 4px; padding: 4px; border-radius: 28px; border: 1px solid #ffffff24; background: #ffffff0d; }
.hpanel .seg button { flex: 1 1 0; min-width: 0; height: 44px; border: 0; border-radius: 22px; background: transparent; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 8px; }
.hpanel .seg button.on { background: var(--hv-accent); color: #1b1205; }
.hpanel .hs { color: var(--hv-text2); font-size: 13px; } .hpanel .hs.hm { color: #c7d0db; margin-top: -2px; } .hpanel .hs:empty { display: none; }
.hpanel .hl { overflow-y: auto; display: flex; flex-direction: column; gap: 6px; min-height: 0; margin: 0 -4px; padding: 0 4px; }
.hpanel .hrow { flex: none; display: grid; grid-template-columns: minmax(0, 9em) 1fr auto; align-items: center; column-gap: 10px; row-gap: 3px; text-align: left; min-height: 56px; padding: 8px 12px; border-radius: 14px; border: 1px solid #ffffff1a; background: #ffffff0d; }
.hpanel .hrow .hn { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hpanel .hrow .hv { font-weight: 600; font-variant-numeric: tabular-nums; }
.hpanel .hrow .hb { height: 10px; border-radius: 5px; background: #ffffff14; overflow: hidden; } .hpanel .hrow .hb i { display: block; height: 100%; background: var(--hv-accent); border-radius: 5px; }
.hpanel .hrow small { grid-column: 1 / -1; color: var(--hv-text2); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.hpanel .hrow.na .hv, .hpanel .hrow.na .hn { color: var(--hv-text2); }
.hpanel .hd { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; min-height: 0; }
.hpanel .hch svg { width: 100%; height: 190px; display: block; } .hpanel .hch text { fill: var(--hv-text2); font-size: 11px; font-family: inherit; }
.hpanel .hlg { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--hv-text2); font-size: 12.5px; } .hpanel .hlg i { display: inline-block; width: 14px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 6px; }
.hpanel .hnums { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.hpanel .hnums div { border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; padding: 8px 10px; } .hpanel .hnums b { display: block; font-size: 18px; font-variant-numeric: tabular-nums; } .hpanel .hnums small { color: var(--hv-text2); }
.hpanel .hmsg { color: var(--hv-text2); padding: 10px 2px; }
.heatmap .tmp { visibility: hidden; }
.hmap { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
.hmap polygon { vector-effect: non-scaling-stroke; stroke: var(--hv-accent); stroke-opacity: .5; stroke-width: 1; pointer-events: fill; cursor: pointer; transition: fill-opacity .3s; }
.hmap polygon.cur { stroke-width: 3; stroke-opacity: 1; }
.hlabs { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
.hlab { position: absolute; transform: translate(-50%, -50%); z-index: 4; display: flex; flex-direction: column; gap: 2px; }
.hlab button { pointer-events: auto; cursor: pointer; border: 0; border-radius: 10px; padding: 4px 8px; background: #0b0f15d0; color: #fff; margin: 0;
  font: 700 14px/1.15 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; white-space: nowrap; box-shadow: 0 1px 4px #000a; font-variant-numeric: tabular-nums; }
.hlab small { display: block; font-weight: 500; font-size: 11px; color: #c9d1db; } .hlab button.cur { outline: 2.5px solid var(--hv-accent); }
.compact .hlab button { font-size: 12px; padding: 3px 6px; } .compact .hlab small { font-size: 10px; }
`;

const ICON = {
  close:
    "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  prev: "M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  next: "M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z",
} as const;

function svgI(k: keyof typeof ICON): TemplateResult {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ICON[k]}"/></svg>`;
}

/** A climate entity on the climate tab, with the rooms it heats and where its numbers come from. */
export interface HeatUnit {
  readonly id: string;
  readonly name: string;
  readonly it: ClimateItem;
  /** The rooms on the plan it heats. */
  readonly rooms: readonly Room[];
  readonly ids: HeatIds;
}

/** The panel and the heat map while they are open, with the panel's head and body. */
interface HeatView {
  readonly el: HTMLElement;
  readonly head: HTMLElement;
  readonly body: HTMLElement;
  readonly map: SVGSVGElement;
  readonly labs: HTMLElement;
}

/** The heating history, opened from a control with `type: history` on the climate tab. */
export class HeatHistory {
  /** The card it shows on. */
  readonly card: HouseView;
  /** The period shown. */
  per: Period = "week";
  /** How many periods back. */
  off = 0;
  /** What the rooms are measured by. */
  metric: Metric = "heat";
  /** The room whose course is shown, or null for the list. */
  unit: string | null = null;
  /** The periods fetched, by period and offset, for five minutes. */
  readonly cache = new Map<string, HeatResult<HeatUnit>>();
  /** The control it was opened from. */
  ctl: Yaml | undefined;
  /** The panel and the heat map, while they are open. */
  view: HeatView | null = null;
  /** The last drawing asked for; an older one that ends later is dropped. */
  seq = 0;
  /** The numbers shown. */
  res: HeatResult<HeatUnit> | undefined;
  /** Called when it closes, unless it closes quietly. */
  onclose: (() => void) | undefined;

  constructor(card: HouseView) {
    this.card = card;
  }

  /** The panel, while it is open. */
  get el(): HTMLElement | null {
    return this.view?.el ?? null;
  }

  /** The heat map over the house, while it is open. */
  get map(): SVGSVGElement | null {
    return this.view?.map ?? null;
  }

  /** The rooms' numbers over the house, while they are open. */
  get labs(): HTMLElement | null {
    return this.view?.labs ?? null;
  }

  private get lang(): string | undefined {
    return nonEmpty(this.card._hass?.locale?.language) ?? undefined;
  }

  /** The rooms: one per climate entity on the tab, with the sensors next to it. */
  _units(): HeatUnit[] {
    const c = this.card;
    const h = c._hass;
    const all = c.rooms.list ?? [];
    const out: HeatUnit[] = [];
    for (const m of c.markers.climates) {
      // One heating circuit may heat several rooms: `rooms:` on the item, else the room it stands in.
      const it = m.it;
      const rooms = it.rooms
        ? list(it.rooms)
            .map((id) => all.find((r) => r.id === id))
            .filter((r): r is Room => !!r)
        : [all.find((r) => c.rooms.inside(it.at, r.outline))].filter((r): r is Room => !!r);
      it.climate.forEach((cl, i) => {
        const fn = nonEmpty(attr(h?.states[cl], "friendly_name"));
        const name = it.climate.length > 1 ? (fn ?? cl) : c.markers.name(it) || (fn ?? cl);
        out.push({ id: cl, name, it, rooms, ids: heatIds(it, cl, i) });
      });
    }
    return out;
  }

  /** The period shown. */
  _range(): HeatRange {
    return heatRange(this.per, this.off, Date.now());
  }

  /** The period in words. */
  _label(r: HeatRange): string {
    return rangeLabel(this.per, this.off, r, this.lang);
  }

  /** The numbers of the period shown, fetched, or kept for five minutes. */
  async _load(): Promise<HeatResult<HeatUnit>> {
    const units = this._units();
    const r = this._range();
    const key = `${this.per}|${String(this.off)}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 300000) return hit;
    const conn = this.card._hass?.connection;
    const ws = (m: HassMessage): Promise<unknown> => {
      if (!conn) throw new TypeError("no connection to Home Assistant");
      return conn.sendMessagePromise(m);
    };
    const id = str(this.ctl?.outdoor);
    const outdoor = id && this.card._hass?.states[id] ? id : null;
    const q = heatQueries(units, r, outdoor);
    const warned = (what: string) => (e: unknown) => {
      warn(`heat: the ${what} could not be read`, e);
      return {};
    };
    const [stats, h1, h2] = await Promise.all([
      q.stats ? ws(q.stats).catch(warned("statistics")) : {},
      q.hist ? ws(q.hist).catch(warned("history")) : {},
      q.histAttrs ? ws(q.histAttrs).catch(warned("history")) : {},
    ]);
    const hist = { ...yaml(h1), ...yaml(h2) };
    const res = heatResult(units, r, stats, hist, q.hiFrom, outdoor, Date.now());
    this.cache.set(key, res);
    return res;
  }

  /** Opens the panel and the heat map for a control. */
  open(ctl: Yaml): void {
    this.ctl = ctl;
    this.close(true);
    const c = this.card;
    const root = c.shadowRoot;
    if (!root) return;
    if (!root.getElementById("heatstyle")) {
      const st = document.createElement("style");
      st.id = "heatstyle";
      st.textContent = STYLE;
      root.appendChild(st);
    }
    const pn = document.createElement("div");
    pn.className = `hpanel ${c._compact ? "hsheet" : "pop"}`;
    pn.setAttribute("role", "dialog");
    pn.setAttribute("aria-label", t("heatingHistory"));
    const head = document.createElement("div");
    head.className = "hhead";
    const body = document.createElement("div");
    body.className = "hbody";
    pn.append(head, body);
    pn.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-a]") : null;
      if (b && !(b instanceof HTMLButtonElement && b.disabled)) this._act(b.dataset);
    });
    // The house stays in sight above it.
    if (c._compact)
      pn.style.height = `${String(Math.round(c._card.getBoundingClientRect().height * 0.58))}px`;
    else {
      const bar = root.querySelector<HTMLElement>(".modes");
      const cr = c._card.getBoundingClientRect();
      if (bar?.offsetHeight)
        pn.style.setProperty(
          "--htop",
          `${String(Math.round(bar.getBoundingClientRect().bottom - cr.top + 12))}px`,
        );
    }
    c._ui.appendChild(pn);
    const map = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    map.setAttribute("class", "hmap");
    map.setAttribute("viewBox", "0 0 1 1");
    map.setAttribute("preserveAspectRatio", "none");
    c._world.appendChild(map);
    const labs = document.createElement("div");
    labs.className = "hlabs";
    c._world.appendChild(labs);
    this.view = { el: pn, head, body, map, labs };
    c._card.classList.add("heatmap");
    c.controls.pad(pn);
    this.unit = null;
    void this.draw(true);
  }

  /** Closes the panel and the heat map; quietly, without telling {@link onclose}. */
  close(quiet?: boolean): void {
    const c = this.card;
    const v = this.view;
    v?.el.remove();
    v?.map.remove();
    v?.labs.remove();
    this.view = null;
    c._card.classList.remove("heatmap");
    if (v) c.controls.pad(null);
    if (!quiet) this.onclose?.();
  }

  /** Whether the panel is open. */
  get isOpen(): boolean {
    return !!this.view;
  }

  /** Does what a button of the panel asks for. */
  _act(d: DOMStringMap): void {
    if (d.a === "close") {
      this.close();
      return;
    }
    if (d.a === "per" && isPeriod(d.v)) {
      this.per = d.v;
      this.off = 0;
    } else if (d.a === "prev") this.off += 1;
    else if (d.a === "next") this.off = Math.max(0, this.off - 1);
    else if (d.a === "metric" && isMetric(d.v)) this.metric = d.v;
    else if (d.a === "unit") this.unit = d.v ?? null;
    else if (d.a === "back") this.unit = null;
    void this.draw(true);
  }

  /** Draws the panel and the map; fetching first says so in the panel. */
  async draw(load: boolean): Promise<void> {
    const v = this.view;
    if (!v) return;
    const r = this._range();
    const seq = (this.seq += 1);
    this._head(v.head, r, null);
    if (load) paint(v.body, html`<p class="hmsg">${t("gettingHistory")}</p>`);
    let res: HeatResult<HeatUnit>;
    try {
      res = await this._load();
    } catch (e) {
      warn("heat: the history could not be read", e);
      if (this.view) paint(this.view.body, html`<p class="hmsg">${t("noHistory")}</p>`);
      return;
    }
    if (this.view !== v || seq !== this.seq) return;
    this.res = res;
    this._head(v.head, r, res);
    this._map(v, res);
    this._body(v.body, res);
  }

  /** The panel's head: the room or Heating, the period, and the choices. */
  _head(head: HTMLElement, r: HeatRange, res: HeatResult<HeatUnit> | null): void {
    const seg = <V extends string>(
      a: string,
      choices: readonly (readonly [V, TextKey])[],
      cur: V,
    ) =>
      html`<div class="seg" role="radiogroup">${choices.map(([v, n]) => html`<button type="button" role="radio" aria-checked="${String(v === cur)}" class="${v === cur ? "on" : ""}" data-a="${a}" data-v="${v}">${t(n)}</button>`)}</div>`;
    const u = this.unit && res ? res.data.find((x) => x.u.id === this.unit) : undefined;
    let note = "";
    if (res) {
      const parts: string[] = [];
      if (res.outdoor?.avg != null)
        parts.push(
          t("outdoorAverage", {
            deg: deg(res.outdoor.avg),
            n: Math.round(res.outdoor.hdd),
          }),
        );
      const froms = res.data.map((x) => x.from).filter((x): x is number => x != null);
      if (!froms.length) parts.push(t("noHeatingData"));
      else {
        const first = Math.min(...froms);
        if (first > r.start + (r.bucket === "hour" ? HOUR : DAY))
          parts.push(
            t("heatingDataFrom", {
              date: new Date(first).toLocaleDateString(this.lang, {
                day: "numeric",
                month: "short",
              }),
            }),
          );
      }
      note = parts.join(" · ");
    }
    const metrics = METRICS.filter(([k]) => k !== "limited" || !res || hasLimited(res.data));
    paint(
      head,
      html`<div class="hh">${u ? html`<button type="button" class="ib" data-a="back" aria-label="${t("allRooms")}">${svgI("prev")}</button><b>${u.u.name}</b>` : html`<b>${t("heating")}</b>`}<span class="hr">${this._label(r)}</span>
      <button type="button" class="ib" data-a="prev" aria-label="${t("earlier")}">${svgI("prev")}</button><button type="button" class="ib" data-a="next" aria-label="${t("later")}" ?disabled=${!this.off}>${svgI("next")}</button>
      <button type="button" class="ib" data-a="close" aria-label="${t("close")}">${svgI("close")}</button></div>
      ${seg("per", PERIODS, this.per)}${u ? nothing : seg("metric", metrics, this.metric)}${u ? nothing : html`<div class="hs hm">${t(HINT[this.metric])}</div>`}<div class="hs">${note || nothing}</div>`,
    );
  }

  /** A room's value in the measure shown; without a source of floor-limited time, its heating. */
  _val(x: HeatRow): number | null {
    if (this.metric === "limited" && !hasLimited(this.res?.data ?? [])) this.metric = "heat";
    return heatValue(x, this.metric);
  }

  /** A value in the measure shown, in words. */
  _fmt(v: number | null): string {
    return heatFmt(v, this.metric);
  }

  /** Each room's place from 0 to 1 in the measure shown. */
  _scale(res: HeatResult<HeatUnit>): (v: number | null) => number | null {
    return heatScale(
      res.data.map((x) => this._val(x)),
      this.metric,
    );
  }

  /** The panel's body: the rooms, or one room's course. */
  _body(b: HTMLElement, res: HeatResult<HeatUnit>): void {
    if (this.unit) {
      const x = res.data.find((d) => d.u.id === this.unit);
      if (x) {
        b.className = "hbody hd";
        paint(b, this._detail(res, x));
        return;
      }
      this.unit = null;
    }
    const sc = this._scale(res);
    const rows = [...res.data].sort((p, q) => (this._val(q) ?? -1) - (this._val(p) ?? -1));
    b.className = "hbody hl";
    paint(
      b,
      rows.length
        ? html`${rows.map((x) => {
            const v = this._val(x);
            const s = sc(v);
            const sub = [
              x.share != null ? `${pct(x.share)} ${t("ofTheTime").toLowerCase()}` : null,
              this.metric !== "limited" && x.limited != null
                ? `${t("heatLimited").toLowerCase()} ${hrs(x.limited)}`
                : null,
              this.metric !== "heat" && x.hours != null
                ? `${t("heating").toLowerCase()} ${hrs(x.hours)}`
                : null,
              x.airAvg != null
                ? `${t("air").toLowerCase()} ${deg(x.airAvg)}${x.tgtAvg != null ? ` / ${deg(x.tgtAvg)}` : ""}`
                : null,
              this.metric !== "floor" && x.flAvg != null
                ? `${t("floor").toLowerCase()} ${deg(x.flAvg)}${x.flMax != null ? ` (${t("max")} ${deg(x.flMax)})` : ""}`
                : this.metric === "floor" && x.flMax != null
                  ? `${t("floor").toLowerCase()} ${t("max")} ${deg(x.flMax)}`
                  : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return html`<button type="button" class="hrow${v == null ? " na" : ""}" data-a="unit" data-v="${x.u.id}"><span class="hn">${x.u.name}</span><span class="hb"><i style="width:${s == null ? 0 : Math.max(2, s * 100)}%"></i></span><span class="hv">${this._fmt(v)}</span>${sub ? html`<small>${sub}</small>` : nothing}</button>`;
          })}`
        : html`<p class="hmsg">${t("noClimate")}</p>`,
    );
  }

  /** One room's course over the period: its temperatures, its heating, and its numbers. */
  _detail(res: HeatResult<HeatUnit>, x: HeatRow<HeatUnit>): TemplateResult {
    // The scales are in a margin on the right, clear of the data.
    const B = res.r.buckets;
    const n = B.length;
    const W0 = 600;
    const G = 52;
    const W = W0 - G;
    const H = 190;
    const top = 10;
    const lineH = 104;
    const barT = 124;
    const barH = 52;
    const temps = [...x.air, ...x.tgt, ...x.fl].filter((v): v is number => v != null);
    const lo = temps.length ? Math.floor(Math.min(...temps) - 0.5) : 18;
    const hi = temps.length ? Math.ceil(Math.max(...temps) + 0.5) : 26;
    const X = (k: number) => ((k + 0.5) / n) * W;
    const Y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * lineH;
    const line = (s: readonly (number | null)[], col: string, dash?: boolean) => {
      let d = "";
      let pen = false;
      s.forEach((v, k) => {
        if (v == null) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`;
        pen = true;
      });
      return d
        ? svg`<path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray=${dash ? "5 4" : nothing}/>`
        : nothing;
    };
    const L = this.lang;
    const tick = (t: number) => {
      const d = new Date(t);
      return this.per === "day"
        ? d.toLocaleTimeString(L, { hour: "2-digit", minute: "2-digit" })
        : this.per === "year"
          ? d.toLocaleDateString(L, { month: "short" })
          : d.toLocaleDateString(L, { day: "numeric", month: "short" });
    };
    // A bar's height is the share of its hour (day, month) the floor heated: the band behind them
    // is a full one, the lines a full and a half.
    const unit = this.per === "month" ? "day" : this.per === "year" ? "month" : "hour";
    const full =
      unit === "hour"
        ? [t("minutes", { m: 60 }), t("minutes", { m: 30 })]
        : unit === "day"
          ? [t("hours", { h: 24 }), t("hours", { h: 12 })]
          : ["100 %", "50 %"];
    const howMuch = (f: number) =>
      unit === "hour"
        ? t("minutes", { m: Math.round(f * 60) })
        : unit === "day"
          ? t("hours", { h: (f * 24).toFixed(1) })
          : `${String(Math.round(f * 100))} %`;
    const marks: readonly (readonly [number, string | undefined])[] = [
      [0, full[0]],
      [0.5, full[1]],
    ];
    const scale = svg`<rect x="0" y="${barT}" width="${W}" height="${barH}" fill="#ffffff08"/>${marks.map(([y]) => svg`<path d="M0 ${barT + barH * y}H${W}" stroke="#ffffff${y ? "14" : "26"}" stroke-dasharray="${y ? "3 4" : "none"}" vector-effect="non-scaling-stroke"/>`)}`;
    const scaleT = marks.map(
      ([y, t]) =>
        svg`<text x="${W0 - 2}" y="${barT + barH * y + (y ? 4 : 9)}" text-anchor="end">${t}</text>`,
    );
    const bw = W / n;
    const bars = B.map(([t0], k) => {
      const h = x.heat[k];
      if (!h || !(h.len > 0)) return nothing;
      const f = Math.min(1, h.v / h.len);
      const l = x.lim[k];
      const fl = l && l.len > 0 ? Math.min(1, l.v / l.len) : 0;
      return svg`<rect x="${(k * bw + bw * 0.1).toFixed(1)}" y="${(barT + barH * (1 - f)).toFixed(1)}" width="${Math.max(0.6, bw * 0.8).toFixed(1)}" height="${(barH * f).toFixed(1)}" fill="#f2b45c"><title>${tick(t0)}: ${howMuch(f)}</title></rect>${fl > 0 ? svg`<rect x="${(k * bw + bw * 0.1).toFixed(1)}" y="${(barT + barH + 2).toFixed(1)}" width="${Math.max(0.6, bw * 0.8).toFixed(1)}" height="4" fill="#9aa6b5" opacity="${(0.3 + 0.7 * fl).toFixed(2)}"/>` : nothing}`;
    });
    const ticks = B.filter((_, k) => k === 0 || k === Math.floor(n / 2) || k === n - 1).map(
      ([t], i) =>
        svg`<text x="${i === 0 ? 2 : i === 2 ? W - 2 : W / 2}" y="${H - 1}" text-anchor="${i === 0 ? "start" : i === 2 ? "end" : "middle"}">${tick(t)}</text>`,
    );
    const grid = [lo, (lo + hi) / 2, hi].map(
      (v) =>
        svg`<path d="M0 ${Y(v).toFixed(1)}H${W}" stroke="#ffffff14"/><text x="${W0 - 2}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(v % 1 ? 1 : 0)}°</text>`,
    );
    const nums: readonly (readonly [string, string])[] = [
      [hrs(x.hours), t("heatHeating")],
      [pct(x.share), t("ofTheTime")],
      [hrs(x.limited), t("heatLimited")],
      [deg(x.airAvg), t("airAverage")],
      [deg(x.tgtAvg), t("targetAverage")],
      [deg(x.flAvg), t("floorAverage")],
      [deg(x.flMax), t("floorHighest")],
    ];
    return html`<div class="hch"><svg viewBox="0 0 ${W0} ${H}" preserveAspectRatio="none" role="img" aria-label="${t("heatChart")}">${grid}${scale}${bars}${line(x.tgt, "#ffffff80", true)}${line(x.fl, "#9fd3ff")}${line(x.air, "#ffffff")}${scaleT}${ticks}</svg></div>
      <div class="hlg"><span><i style="background:#fff"></i>${t("air")}</span><span><i style="background:#ffffff80"></i>${t("target")}</span><span><i style="background:#9fd3ff"></i>${t("floor")}</span><span><i style="background:#f2b45c;height:8px"></i>${t(unit === "hour" ? "heatOfHour" : unit === "day" ? "heatOfDay" : "heatOfMonth")}</span><span><i style="background:#9aa6b5"></i>${t("heatLimited")}</span></div><div class="hnums">${nums.map(([v, l]) => html`<div><b>${v}</b><small>${l}</small></div>`)}</div>`;
  }

  /**
   * The heat map: each room's floor coloured by its value, amber and stronger for more, and its
   * numbers where its temperature usually shows.
   */
  _map({ map, labs }: HeatView, res: HeatResult<HeatUnit>): void {
    map.replaceChildren();
    labs.replaceChildren();
    const sc = this._scale(res);
    const byRoom = new Map<Room, HeatRow<HeatUnit>[]>();
    const byItem = new Map<ClimateItem, HeatRow<HeatUnit>[]>();
    for (const x of res.data) {
      for (const r of x.u.rooms) byRoom.set(r, [...(byRoom.get(r) ?? []), x]);
      byItem.set(x.u.it, [...(byItem.get(x.u.it) ?? []), x]);
    }
    for (const [room, xs] of byRoom) {
      const s = avg(xs.map((x) => sc(this._val(x))));
      const p = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      p.setAttribute("points", room.outline.map((q) => q.join(",")).join(" "));
      p.setAttribute("fill", "#f2b45c");
      p.setAttribute("fill-opacity", s == null ? "0" : String(0.08 + 0.62 * s));
      if (xs.some((x) => x.u.id === this.unit)) p.classList.add("cur");
      // A room two thermostats heat (an open kitchen and living room): tapped again, the next.
      p.dataset.units = xs.map((x) => x.u.id).join(",");
      p.addEventListener("click", () => {
        const i = xs.findIndex((x) => x.u.id === this.unit);
        for (const [k, x] of xs.entries()) if (k === (i + 1) % xs.length) this.unit = x.u.id;
        void this.draw(false);
      });
      map.appendChild(p);
    }
    // Each thermostat's numbers are a button of their own: where two share a place, each picks its own.
    for (const [it, xs] of byItem) {
      const g = document.createElement("div");
      g.className = "hlab" + (xs.length > 1 ? " many" : "");
      const at: Point = it.at;
      g.style.left = `${String(at[0] * 100)}%`;
      g.style.top = `${String(at[1] * 100)}%`;
      for (const x of xs) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.unit = x.u.id;
        b.className = x.u.id === this.unit ? "cur" : "";
        const v = this._fmt(this._val(x));
        paint(
          b,
          html`${v}${xs.length > 1 ? html`<small>${x.u.name}</small>` : x.share != null && this.metric === "heat" ? html`<small>${pct(x.share)}</small>` : nothing}`,
        );
        b.setAttribute("aria-label", `${x.u.name}: ${v}`);
        b.addEventListener("click", () => {
          this.unit = x.u.id;
          void this.draw(false);
        });
        g.appendChild(b);
      }
      labs.appendChild(g);
    }
  }
}
