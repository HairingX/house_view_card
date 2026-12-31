/**
 * A car's pane in the charging window: its name and charge on top, its own picture large, the
 * charge as a bar with its limit, then four tabs that each say how that part of the car is
 * (Charging, Climate, Doors, Car), and under them only what the chosen one is about.
 *
 * @packageDocumentation
 */

import { html, svg, nothing, type TemplateResult } from "lit";
import { attr, attrStr, isLive, type HassEntity } from "../../core/hass.ts";
import { nonEmpty, or, str, type Yaml } from "../../core/values.ts";
import { groups, scalar } from "../../model/ev.ts";
import { picKind } from "../../model/icons.ts";
import {
  CAR_SIDES,
  CONTROL_LOOKS,
  PART_WORDS,
  partWord,
  ago,
  bareName,
  carControls,
  carOperation,
  carParts,
  carSettings,
  carStats,
  carTabs,
  climateOn,
  clock,
  dialTarget,
  doorsSay,
  inspectionStat,
  limitRange,
  minutesStat,
  mmss,
  newOps,
  nf,
  numberStat,
  openWord,
  opsBusy,
  runOps,
  sayLine,
  sendOp,
  snapLimit,
  statusPicture,
  sumLine,
  switchOn,
  tabLook,
  zoneName,
  type CarControl,
  type CarOps,
  type CarStat,
  type CarTab,
  type Locale,
} from "../../model/car.ts";
import type { HouseView } from "../card.ts";
import { answer } from "../press.ts";
import type { Ev } from "./charger.ts";
import type { Redraw } from "./types.ts";
import { paint } from "../lit.ts";
import { all, one, oneOf } from "./dom.ts";
import { t } from "../../core/i18n.ts";

const CHEV = html`<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>`;

const DOOR = (x: string, y: number, side: number): TemplateResult =>
  svg`<line class="pt door" data-p="door_${x}" x1="${side * 62 + 100}" y1="${y}" x2="${side * 62 + 100}" y2="${y + 62}" style="transform-origin:${side * 62 + 100}px ${y}px"/>`;
const WIN = (x: string, y: number, side: number): TemplateResult =>
  svg`<line class="pt win" data-p="window_${x}" x1="${side * 52 + 100}" y1="${y + 8}" x2="${side * 52 + 100}" y2="${y + 46}"/>`;

/** The car from above, each part that can be open drawn on its own. */
const CAR_TOP = html`<svg class="c9top" viewBox="0 0 200 330" aria-hidden="true">
        <rect class="wh" x="30" y="58" width="10" height="40" rx="4"/><rect class="wh" x="160" y="58" width="10" height="40" rx="4"/><rect class="wh" x="30" y="232" width="10" height="40" rx="4"/><rect class="wh" x="160" y="232" width="10" height="40" rx="4"/>
        <path class="body" d="M70 14 Q100 6 130 14 Q160 22 162 60 L162 280 Q160 316 130 320 L70 320 Q40 316 38 280 L38 60 Q40 22 70 14Z"/>
        <path class="pt hood" data-p="bonnet" d="M48 70 Q52 26 100 22 Q148 26 152 70 Z"/>
        <path class="glass" d="M52 96 Q100 82 148 96 L140 128 Q100 120 60 128 Z"/><path class="glass" d="M60 254 Q100 262 140 254 L146 276 Q100 286 54 276 Z"/>
        <rect class="pt roof" data-p="sunroof" x="70" y="146" width="60" height="78" rx="10"/>
        <path class="pt boot" data-p="trunk" d="M50 286 Q100 296 150 286 L152 302 Q148 314 100 314 Q52 314 48 302 Z"/>
        <rect class="pt lamp" data-p="lights" x="52" y="18" width="18" height="6" rx="3"/><rect class="pt lamp" data-p="lights" x="130" y="18" width="18" height="6" rx="3"/>
        <rect class="pt lamp rear" data-p="lights" x="50" y="312" width="18" height="5" rx="2.5"/><rect class="pt lamp rear" data-p="lights" x="132" y="312" width="18" height="5" rx="2.5"/>
        ${WIN("front_left", 120, -1)}${WIN("front_right", 120, 1)}${WIN("rear_left", 186, -1)}${WIN("rear_right", 186, 1)}
        ${DOOR("front_left", 120, -1)}${DOOR("front_right", 120, 1)}${DOOR("rear_left", 186, -1)}${DOOR("rear_right", 186, 1)}
      </svg>`;

/** Sets an element's text only when it changes, so that nothing is laid out again for nothing. */
function setText(e: Element | null | undefined, value: string): void {
  if (e && e.textContent !== value) e.textContent = value;
}

/** Sets an icon only when it changes. */
function setIcon(e: Element | null | undefined, ic: string): void {
  if (e && e.getAttribute("icon") !== ic) e.setAttribute("icon", ic);
}

/** The cars' panes in the charging window, and what each keeps while the card lives. */
export class CarPanes {
  readonly #house: HouseView;
  readonly #ev: Ev;
  /** The tab chosen in each car's pane, by the car's place. */
  tabs: Record<number, string> = {};
  /** The commands sent to each car, by its place: they outlive the window. */
  ops: Record<number, CarOps> = {};
  /** When the charge limit was last let go: the tap that ends a drag opens nothing. */
  #noTap: number | undefined;

  constructor(house: HouseView, ev: Ev) {
    this.#house = house;
    this.#ev = ev;
  }

  /** A car's own picture, shown large: from a URL, a brand or an entity; null for an icon. */
  image(c: Yaml): string | null {
    const h = this.#house;
    if (!c.image || picKind(c.image) === "icon") return null;
    const kind = picKind(c.image);
    if (kind === "url") return scalar(c.image);
    if (kind === "brand") return h.icons.brandSrc(c.image) || null;
    return nonEmpty(attrStr(h._st(str(c.image)), "entity_picture"));
  }

  /** Draws a car's pane in an element; gives what draws it again. */
  pane(pane: HTMLElement, c: Yaml, i: number): Redraw {
    const house = this.#house;
    const h = house._hass;
    if (!h) return () => undefined;
    const L: Locale = nonEmpty(h.locale?.language) ?? [];
    // an entity the YAML names, when Home Assistant has it
    const pid = (k: unknown): string | null => {
      const id = str(k);
      return id && h.states[id] ? id : null;
    };
    const cname = str(c.name) ?? "";
    const where = or(str(c.location), null);
    const clim = or(str(c.climate), null);
    const target = str(c.target);
    const battery = str(c.battery);
    const CTL = carControls(c.controls, pid);
    const kindOf = (id: string): string => {
      let kind = "";
      for (const x of CTL) if (x.id === id) kind = x.kind;
      return kind;
    };
    const SET = carSettings(c.settings, pid);
    const nameOf = (r: { label: string | undefined; id: string }): string =>
      or(r.label, bareName(or(attrStr(house._st(r.id), "friendly_name"), r.id), cname));

    // A command to the car takes minutes: what was pressed says it is on its way until the car
    // reports it done or failed, and the ops are kept on the card, so they outlive the window.
    const OP = carOperation(c.operation);
    const ops = (this.ops[i] ??= newOps());
    const keys = (): [string, string][] => {
      const pairs: [string, string | null | undefined][] = [
        ...CTL.map((x, k): [string, string] => [`q:${String(k)}`, x.id]),
        ...SET.flatMap((g, gi) =>
          g.rows.map((r, ri): [string, string] => [`set:${String(gi)}:${String(ri)}`, r.id]),
        ),
        ["temp", clim],
        ["lim", target],
      ];
      return pairs.flatMap(([k, id]): [string, string][] => (id ? [[k, id]] : []));
    };
    const keysFor = (name: unknown): string[] => {
      const ks: string[] = [];
      const has = (id: string | null | undefined): boolean =>
        !!id && (OP?.byEntity[id] ?? []).includes(String(name));
      CTL.forEach((x, k) => {
        if (has(x.id)) ks.push(`q:${String(k)}`);
      });
      SET.forEach((g, gi) => {
        g.rows.forEach((r, ri) => {
          if (has(r.id)) ks.push(`set:${String(gi)}:${String(ri)}`);
        });
      });
      if (has(clim)) ks.push("temp");
      if (has(target)) ks.push("lim");
      return ks;
    };
    const opEntity = (): HassEntity | undefined => (OP?.entity ? house._st(OP.entity) : undefined);
    const opBusy = (): boolean => !!OP && opsBusy(ops, OP, opEntity(), Date.now());
    const opTick = (): void => {
      if (ops.iv || !OP) return;
      const iv = setInterval(() => {
        if (!pane.isConnected || (!ops.pend.length && !ops.flash.length && !opBusy())) {
          clearInterval(iv);
          ops.iv = null;
        }
        if (pane.isConnected) draw();
      }, 1000);
      ops.iv = iv;
    };
    // throttle: the integration ignores a second command to the same control for a while; want:
    // whether what it sets has become what was asked, then it is done whatever the car reports
    const sent = (key: string, want: (() => boolean) | undefined): boolean => {
      if (!OP) return true;
      const ok = sendOp(ops, OP, key, want, Date.now());
      opTick();
      draw();
      return ok;
    };
    const isOn = (id: string): boolean | null => switchOn(id, house._st(id)?.state);
    const flip = (id: string): (() => boolean) => {
      const was = isOn(id);
      return () => was !== null && isOn(id) === !was;
    };
    const opRun = (): void => {
      if (!OP) return;
      const more = runOps(ops, {
        op: OP,
        st: (id) => house._st(id),
        now: Date.now(),
        battery,
        keys: keys(),
        keysFor,
      });
      if (more) opTick();
    };
    const opTab = (key: string): string | null | undefined => {
      const [k, a] = key.split(":");
      return k === "q"
        ? CTL[Number(a)]?.tab
        : k === "set"
          ? SET[Number(a)]?.tab
          : k === "temp"
            ? "climate"
            : null;
    };
    const opEl = (key: string): Element | null =>
      key.startsWith("q:")
        ? pane.querySelector(`.qs[data-k="${key.slice(2)}"]`)
        : key.startsWith("set:")
          ? pane.querySelector(key.replace(/^set:([^:]*):(.*)$/, '.c9t[data-g="$1"][data-r="$2"]'))
          : key === "temp"
            ? pane.querySelector(".c9dial")
            : pane.querySelector(".c7bar");
    const opDraw = (): void => {
      if (!OP) return;
      for (const e of pane.querySelectorAll(".opgo, .opok, .opbad"))
        e.classList.remove("opgo", "opok", "opbad");
      for (const e of pane.querySelectorAll(".c7l.oppend")) e.classList.remove("oppend");
      const say = (e: Element, value: string): void => {
        setText(e.querySelector("small, .out, .kt"), value);
      };
      const busy = ops.busyKeys;
      for (const p of [
        ...ops.pend,
        ...busy.filter((k) => !ops.pend.some((q) => q.key === k)).map((key) => ({ key })),
      ]) {
        const e = opEl(p.key);
        if (e) {
          e.classList.add("opgo");
          say(
            e,
            p.key === "lim"
              ? t("sendingValue", { value: knobText.textContent.replace(/ ·.*/, "") })
              : t("sendingToCar"),
          );
        }
        const tab = opTab(p.key);
        if (tab) pane.querySelector(`.c7l[data-t="${tab}"]`)?.classList.add("oppend");
      }
      for (const f of ops.flash) {
        const e = f.key && opEl(f.key);
        if (e) {
          e.classList.add(f.res === "ok" ? "opok" : f.res === "wait" ? "opgo" : "opbad");
          say(
            e,
            f.res === "ok"
              ? t("done")
              : f.res === "wait"
                ? t("waitThenAgain", { n: String(f.left) })
                : t("failed"),
          );
        }
      }
      const s = opEntity();
      const bad = ops.flash.find((f) => f.res === "bad");
      const all0 = keys();
      const busySince = busy
        .map((k) => Date.parse(house._st(all0.find(([kk]) => kk === k)?.[1])?.last_changed ?? ""))
        .filter(Number.isFinite);
      const since = Math.min(
        ...ops.pend.map((p) => p.t),
        ...busySince,
        s && opBusy() ? Date.parse(s.last_changed) || Infinity : Infinity,
      );
      up.classList.toggle("opgo", Number.isFinite(since));
      up.classList.toggle("opbad", !Number.isFinite(since) && !!bad);
      if (Number.isFinite(since))
        setText(up, t("sendingToCarFor", { time: mmss(Date.now() - since) }));
      else if (bad) setText(up, bad.err ? t("carCouldNotWhy", { why: bad.err }) : t("carCouldNot"));
    };

    // numbers: an icon, the number, one word
    const STAT = carStats(c, pid);
    const statsOf = (tab: string): readonly CarStat[] =>
      tab === "charging" || tab === "climate" || tab === "car" ? STAT[tab] : [];
    // the doors, from above: which sensor is which part of the drawing; the integration's own
    // status picture of the car from above when it has one, else the drawing
    const PART = carParts(c.doors, pid);
    const statusPic = pid(c.status_image);
    const drawn = CAR_SIDES.some((x) => PART["door_" + x]);
    const openList = drawn ? Object.keys(PART_WORDS).filter((k) => PART[k]) : [];
    const listRows = drawn
      ? []
      : Array.isArray(c.open)
        ? c.open.flatMap((id: unknown) => (typeof id === "string" && h.states[id] ? [id] : []))
        : [];
    const tabs = carTabs(c.tabs).filter(
      ([tab]) =>
        CTL.some((x) => x.tab === tab) ||
        SET.some((g) => g.tab === tab) ||
        statsOf(tab).length ||
        (tab === "charging" && !!c.target) ||
        (tab === "climate" && !!clim) ||
        (tab === "doors" && (!!statusPic || drawn || !!listRows.length || !!c.locked)) ||
        (tab === "car" && c.more),
    );
    const kept = this.tabs[i];
    let cur: string | undefined = kept && tabs.some(([tab]) => tab === kept) ? kept : tabs[0]?.[0];

    const ctlHtml = (tab: string): TemplateResult | string =>
      CTL.some((x) => x.tab === tab)
        ? html`<div class="c7ctl">${CTL.map((x, k) =>
            x.tab === tab
              ? html`<button type="button" class="qs" data-k="${k}" @click=${() => {
                  ctlTap(x, k);
                }}><ha-icon></ha-icon><span><b></b><small></small></span></button>`
              : "",
          )}</div>${CTL.some((x) => x.tab === tab && kindOf(x.id) === "charging") ? html`<p class="c9hint">${t("carChargeHint")}</p>` : ""}`
        : "";
    const statHtml = (tab: string): TemplateResult | string =>
      statsOf(tab).length
        ? html`<div class="c9stats">${statsOf(tab).map(
            (r, k) =>
              html`<button type="button" class="c9s" data-t="${tab}" data-v="${k}" @click=${() => {
                statTap(r);
              }}><ha-icon icon="${house.icons.of(r.ic)}"></ha-icon><b></b><small>${r.label}</small></button>`,
          )}</div>`
        : "";
    // settings change how the car behaves, not what it does now: folded away at the bottom
    const setHtml = (tab: string): TemplateResult | string =>
      !SET.some((g) => g.tab === tab)
        ? ""
        : html`<details class="c9adv"><summary class="cr"><ha-icon class="cri" icon="${house.icons.of("settings")}"></ha-icon><span class="crl">${t("settings")}</span><span class="crv"></span>${CHEV}</summary><div class="c9advb">${SET.map(
            (g, gi) =>
              g.tab !== tab
                ? ""
                : html`${g.title ? html`<h5>${g.title}</h5>` : ""}<div class="c9tog">${g.rows.map(
                    (r, ri) =>
                      html`<button type="button" class="c9t" role="switch" data-g="${gi}" data-r="${ri}" @click=${() => {
                        setTap(gi, ri, r.id);
                      }}><span><ha-icon icon="${or(r.icon, house.icons.of("car_setting"))}"></ha-icon></span><small>${nameOf(r)}</small></button>`,
                  )}</div>`,
          )}</div></details>`;
    const listName = (id: string): string =>
      bareName(or(attrStr(h.states[id], "friendly_name"), id), cname);
    const sec = (
      tab: CarTab,
    ): TemplateResult => html`<section class="c7sec" data-t="${tab}" role="tabpanel" ?hidden=${tab !== cur}>
        ${tab === "charging" ? html`${ctlHtml(tab)}${statHtml(tab)}${setHtml(tab)}` : ""}
        ${
          tab === "climate"
            ? html`${
                clim
                  ? html`<div class="c9dial"><button type="button" class="c7st c9big" data-d="-1" aria-label="${t("colder")}" @click=${() => {
                      dialTap(-1);
                    }}>−</button><div><b class="tv"></b><small class="out"></small></div><button type="button" class="c7st c9big" data-d="1" aria-label="${t("warmer")}" @click=${() => {
                      dialTap(1);
                    }}>+</button></div>`
                  : ""
              }${ctlHtml(tab)}${statHtml(tab)}${setHtml(tab)}`
            : ""
        }
        ${
          tab === "doors"
            ? html`${statusPic ? html`<div class="c9car spic"><button type="button" class="c9lock"><ha-icon></ha-icon></button><img class="c9stat" alt="${t("carFromAbove")}"></div>` : drawn ? html`<div class="c9car"><button type="button" class="c9lock"><ha-icon></ha-icon></button>${CAR_TOP}</div>` : ""}<p class="c9say"></p>${
                listRows.length
                  ? html`<div class="c3list c7vals">${listRows.map(
                      (id, k) =>
                        html`<button type="button" class="cr" data-o="${k}" @click=${() => {
                          house._moreInfo(id);
                        }}><span class="crl">${listName(id)}</span><span class="crv"></span>${CHEV}</button>`,
                    )}</div>`
                  : ""
              }${ctlHtml(tab)}${setHtml(tab)}`
            : ""
        }
        ${tab === "car" ? html`${statHtml(tab)}${ctlHtml(tab)}${setHtml(tab)}<p class="c9foot"></p><div class="c3list"><details class="evmore c3more"><summary class="cr"><span class="crl">${t("moreAboutCar")}</span><span class="crv"></span>${CHEV}</summary><div class="evlist"></div></details></div>` : ""}
      </section>`;
    paint(
      pane,
      html`<div class="car3 car7">
        <div class="c7head"><div class="c7t"><h3 class="c3name"></h3>
            <button type="button" class="c7sum"><span class="c7cell"><i></i></span><b></b><ha-icon class="c7bolt" icon="${house.icons.of("car_battery")}"></ha-icon></button>
            <p class="c7say"></p></div><span class="c7upd"></span></div>
        <button type="button" class="c7car" aria-label="${t("theCar")}"><img class="c7pic" alt=""><ha-icon class="c3none" icon="${house.icons.of("car_picture")}" hidden></ha-icon></button>
        <div class="c7bar" role="slider" aria-label="${t("chargeLimit")}" tabindex="0"><i class="f"></i><i class="k"></i><span class="kt"></span></div>
        <div class="c7looks" role="tablist">${tabs.map(
          ([tab, n]) =>
            html`<button type="button" class="c7l" role="tab" data-t="${tab}" aria-selected="${String(tab === cur)}" @click=${() => {
              pick(tab);
            }}><span class="c7li"><ha-icon></ha-icon><em data-badge hidden></em></span><b>${n}</b><small></small></button>`,
        )}</div>
        ${tabs.map(([tab]) => sec(tab))}
      </div>`,
    );
    const q = (sel: string): HTMLElement | null => pane.querySelector<HTMLElement>(sel);
    const root = one(pane, ".car7");
    const bar = one(pane, ".c7bar");
    const knob = one(bar, ".k");
    const knobText = one(bar, ".kt");
    const up = one(pane, ".c7upd");
    const img = oneOf(pane, ".c7pic", HTMLImageElement);
    const none = one(pane, ".c3none");
    const tabEls = tabs.map(([tab]) => [tab, one(pane, `.c7l[data-t="${tab}"]`)] as const);
    const lift = Math.max(0, Number(c.image_lift) || 0);
    if (lift) {
      root.style.setProperty("--lift", `${String(lift)}px`);
      root.classList.add("lifted");
    }
    const tap = (sel: string, id: string | undefined): void => {
      q(sel)?.addEventListener("click", () => {
        if (id) house._moreInfo(id);
      });
    };
    tap(".c7sum", str(c.range));
    tap(".c7car", battery);
    tap(".c9lock", str(c.locked));

    // the charge limit: the knob on the bar, dragged (or the arrow keys); it snaps to the steps
    // the car takes, and is set when let go
    {
      let drag: { v: number } | null = null;
      const settable = /^(number|input_number)\./.test(target ?? "");
      const lims = (): ReturnType<typeof limitRange> =>
        limitRange({ ...house._st(target)?.attributes });
      const at = (x: number): number => {
        const r = bar.getBoundingClientRect();
        return snapLimit(((x - r.left) / r.width) * 100, lims());
      };
      const show = (v: number): void => {
        bar.style.setProperty("--lim", String(v / 100));
        knobText.textContent = `${String(v)} %`;
        bar.setAttribute("aria-valuenow", String(v));
      };
      const put = (v: number): void => {
        if (!settable || !target || v === Math.round(house._num(target))) return;
        if (!sent("lim", () => Math.round(house._num(target)) === v)) {
          draw();
          return;
        }
        house._svc(target.slice(0, target.indexOf(".")), "set_value", {
          entity_id: target,
          value: v,
        });
        answer(house, knob);
      };
      bar.addEventListener("pointerdown", (e) => {
        if (knob.hidden || !settable) return;
        const kr = knob.getBoundingClientRect();
        if (Math.abs(e.clientX - (kr.left + kr.width / 2)) > 36) return;
        drag = { v: Math.round(house._num(target)) };
        bar.setPointerCapture(e.pointerId);
        bar.classList.add("drag");
        e.preventDefault();
      });
      bar.addEventListener("pointermove", (e) => {
        if (drag) show((drag.v = at(e.clientX)));
      });
      const end = (): void => {
        if (!drag) return;
        const v = drag.v;
        drag = null;
        bar.classList.remove("drag");
        this.#noTap = Date.now();
        put(v);
      };
      bar.addEventListener("pointerup", end);
      bar.addEventListener("pointercancel", () => {
        drag = null;
        bar.classList.remove("drag");
        draw();
      });
      bar.addEventListener("click", () => {
        if (Date.now() - (this.#noTap ?? 0) > 400) house._moreInfo(battery);
      });
      bar.addEventListener("keydown", (e) => {
        const d =
          e.key === "ArrowRight" || e.key === "ArrowUp"
            ? 1
            : e.key === "ArrowLeft" || e.key === "ArrowDown"
              ? -1
              : 0;
        if (!d || knob.hidden) return;
        e.preventDefault();
        const { lo, hi, step } = lims();
        const v = Math.max(lo, Math.min(hi, Math.round(house._num(target)) + d * step));
        show(v);
        put(v);
      });
    }

    // the tabs: the one chosen is kept for the car while the card lives
    const pick = (tab: CarTab): void => {
      cur = tab;
      this.tabs[i] = tab;
      for (const x of all(pane, ".c7l"))
        x.setAttribute("aria-selected", String(x.dataset.t === tab));
      for (const x of all(pane, ".c7sec")) x.hidden = x.dataset.t !== tab;
      draw();
    };
    const turn = (id: string, el: Element): void => {
      const st = house._st(id);
      if (!st || st.state === "unavailable") return;
      const d = id.split(".")[0];
      const on = d === "climate" ? !["off", "unknown"].includes(st.state) : st.state === "on";
      house._svc(d === "climate" ? "climate" : "homeassistant", on ? "turn_off" : "turn_on", {
        entity_id: id,
      });
      answer(house, el);
    };
    const ctlTap = (x: CarControl, k: number): void => {
      const qs = oneOf(pane, `.qs[data-k="${String(k)}"]`, HTMLButtonElement);
      if (qs.disabled) return;
      // charging: stop it while it charges, whatever the switch says
      const stop =
        kindOf(x.id) === "charging" &&
        this.#ev.carNow(c).charging &&
        house._st(x.id)?.state !== "on";
      if (!sent(`q:${String(k)}`, stop ? () => !this.#ev.carNow(c).charging : flip(x.id))) return;
      if (
        kindOf(x.id) === "charging" &&
        this.#ev.carNow(c).charging &&
        house._st(x.id)?.state !== "on"
      ) {
        house._svc("homeassistant", "turn_off", { entity_id: x.id });
        answer(house, qs);
        return;
      }
      turn(x.id, qs);
    };
    const setTap = (gi: number, ri: number, id: string): void => {
      if (!sent(`set:${String(gi)}:${String(ri)}`, flip(id))) return;
      turn(id, one(pane, `.c9t[data-g="${String(gi)}"][data-r="${String(ri)}"]`));
    };
    const dialTap = (d: number): void => {
      const st = house._st(clim);
      if (!clim || !st || st.state === "unavailable") return;
      const to = dialTarget(st.attributes, d);
      if (!sent("temp", () => Math.abs(Number(attr(house._st(clim), "temperature")) - to) < 1e-6))
        return;
      house._svc("climate", "set_temperature", { entity_id: clim, temperature: to });
      answer(house, one(pane, `.c9dial .c7st[data-d="${String(d)}"]`));
    };
    const statTap = (r: CarStat): void => {
      const id = r.id === "svc" ? str(c.inspection) : r.id;
      if (id) house._moreInfo(id);
    };
    pane.addEventListener("click", (e) => {
      if (!(e.target instanceof Element)) return;
      const tg0 = e.target;
      const part = tg0.closest(".pt")?.getAttribute("data-p");
      if (part && PART[part]) {
        house._moreInfo(PART[part]);
        return;
      }
      if (tg0.closest(".c9stat")) {
        const o = openList.find((k) => house._st(PART[k])?.state === "on");
        house._moreInfo(o ? PART[o] : or(str(c.locked), statusPic));
      }
    });
    const more = pane.querySelector<HTMLDetailsElement>(".evmore");
    const moreDraw = more
      ? this.#ev.charger.list(more, or(str(c.device), battery), groups(c.more), [])
      : () => undefined;
    more?.addEventListener("toggle", () => {
      moreDraw();
    });
    const zone = (): string => zoneName(house._st(where), h.states, house._fmt(where, "–"));
    // a number as [value, unit]: minutes as hours and minutes, the next inspection as days (or
    // the date it gives)
    const stat = (r: CarStat): [string, string] => {
      if (r.kind === "where") return [zone(), ""];
      if (r.kind === "svc") {
        const ins = str(c.inspection);
        return inspectionStat(house._st(ins), house._fmt(ins, "–"), L);
      }
      const st = house._st(r.id);
      if (!isLive(st)) return ["–", ""];
      if (r.kind === "min") return minutesStat(this.#ev.minutesLeft(r.id));
      return numberStat(st, house._fmt(r.id, "–"), L);
    };
    const draw = (): void => {
      draw0();
      opRun();
      opDraw();
    };
    const draw0 = (): void => {
      moreDraw();
      const n = this.#ev.carNow(c);
      const bat = Number.isFinite(n.bat) ? Math.max(0, Math.min(100, n.bat)) : 0;
      const lim = Number.isFinite(n.target) ? n.target : null;
      root.className =
        "car3 car7" +
        (lift ? " lifted" : "") +
        (n.charging ? " on" : n.plug ? " mid" : "") +
        (Number.isFinite(n.bat) && n.bat < 20 ? " low" : "");
      setText(q(".c3name"), cname || t("carCar"));
      const upd = house._st(str(c.updated))?.state;
      const d = upd ? new Date(upd) : null;
      setText(
        up,
        d && !isNaN(d.getTime()) ? t("updated", { ago: ago(d.getTime(), Date.now(), L) }) : "",
      );
      // the charge, in one line: how full, how far; then what it is doing
      root.style.setProperty("--bat", String(bat / 100));
      if (!bar.classList.contains("drag"))
        bar.style.setProperty("--lim", String((lim ?? 100) / 100));
      setText(q(".c7sum b"), sumLine(n, L));
      one(pane, ".c7bolt").hidden = !n.charging;
      const cu = this.#ev.unlocked(str(c.cable_lock) ?? "");
      setText(q(".c7say"), sayLine(n, lim, cu, Date.now(), L));
      const pic = this.image(c);
      img.hidden = !pic;
      none.hidden = !!pic;
      if (pic && img.getAttribute("src") !== pic) img.src = pic;
      const image = str(c.image);
      const ic = image && picKind(image) === "icon" ? image : house.icons.of("car_picture");
      if (none.getAttribute("icon") !== ic) none.setAttribute("icon", ic);
      if (!bar.classList.contains("drag")) {
        knob.hidden = knobText.hidden = lim == null;
        setText(knobText, lim != null ? `${String(Math.round(lim))} %` : "");
        bar.setAttribute("aria-valuenow", lim != null ? String(lim) : "");
      }
      // the tabs say how each part is: its icon, a word, a count of what is open on Doors
      const un = this.#ev.unlocked(str(c.locked) ?? "");
      const opn = drawn
        ? openList.filter((k) => house._st(PART[k])?.state === "on")
        : listRows.filter((id) => house._st(id)?.state === "on");
      const cl = house._st(clim);
      const clOn = climateOn(cl);
      const tt = Number(attr(cl, "temperature"));
      const look = {
        n,
        cableUnlocked: cu,
        climate: cl,
        unlocked: un,
        openCount: opn.length,
        home: house._st(where)?.state === "home",
        carSub: where ? zone() : c.mileage ? house._fmt(str(c.mileage), "–") : "",
      };
      for (const [tab, b] of tabEls) {
        const { icon: tic, sub, cls } = tabLook(tab, look, L);
        setIcon(b.querySelector("ha-icon"), house.icons.of(tic));
        setText(b.querySelector("small"), sub);
        for (const x of ["c3on", "c3alert", "c7go"]) b.classList.toggle(x, cls === x);
        const em = one(b, "em");
        const cnt = tab === "doors" ? opn.length + (un ? 1 : 0) : 0;
        em.hidden = !cnt;
        setText(em, String(cnt));
      }
      // only the chosen tab is filled
      if (!cur) return;
      const sc = one(pane, `.c7sec[data-t="${cur}"]`);
      const dial = sc.querySelector(".c9dial");
      if (dial) {
        const out = house._num(str(c.outside_temperature));
        setText(dial.querySelector(".tv"), Number.isFinite(tt) ? `${nf(tt, L, 1)}°` : "–");
        setText(
          dial.querySelector(".out"),
          Number.isFinite(out) ? t("outside", { deg: nf(out, L, 1) }) : "",
        );
        dial.classList.toggle("on", clOn);
      }
      for (const [k0, x] of CTL.entries()) {
        const b = sc.querySelector<HTMLButtonElement>(`.qs[data-k="${String(k0)}"]`);
        if (!b) continue;
        const st = house._st(x.id);
        const k = kindOf(x.id);
        const na = !st || st.state === "unavailable";
        const on =
          !na &&
          (x.id.startsWith("climate.")
            ? !["off", "unknown"].includes(st.state)
            : st.state === "on" || (k === "charging" && n.charging));
        const [icOn, icOff, word] = CONTROL_LOOKS[k] ?? ["control", "control_off", null];
        const ic0 = or(x.icon, house.icons.of(icOn));
        const ic1 = or(x.icon_off, or(x.icon, house.icons.of(icOff)));
        if (k === "charging") {
          // an action, said as one: Stop / Start charging; grey while no cable is in
          const off = na || (!n.plug && !on);
          setIcon(b.querySelector("ha-icon"), on ? ic0 : ic1);
          setText(b.querySelector("b"), on ? t("stopCharging") : t("startCharging"));
          setText(
            b.querySelector("small"),
            na ? t("unavailable") : !n.plug && !on ? t("carNotPluggedIn") : t("overridesCar"),
          );
          b.classList.remove("on");
          b.disabled = off;
          b.setAttribute("aria-pressed", String(on));
          continue;
        }
        const sub = na ? t("unavailable") : on ? t("on") : t("off");
        setIcon(b.querySelector("ha-icon"), on ? ic0 : ic1);
        setText(b.querySelector("b"), or(x.label, or(word ? t(word) : "", nameOf(x))));
        setText(b.querySelector("small"), sub);
        b.classList.toggle("on", on);
        b.disabled = na;
        b.setAttribute("aria-pressed", String(on));
      }
      for (const [k0, r] of statsOf(cur).entries()) {
        const b = one(sc, `.c9s[data-v="${String(k0)}"]`);
        const [v, u] = stat(r);
        const ws = r.kind === "where" ? house._st(where) : undefined;
        // what only means something while it charges
        b.hidden =
          (v === "–" && (r.kind === "min" || r.kind === "live")) ||
          (r.kind === "live" && !n.charging);
        paint(one(b, "b"), html`${v}${u ? html`<span>${u}</span>` : nothing}`);
        setText(
          b.querySelector("small"),
          ws?.last_changed ? t("sinceTime", { time: clock(ws.last_changed, L) }) : r.label,
        );
      }
      for (const b of sc.querySelectorAll<HTMLButtonElement>(".c9t")) {
        const r = SET[Number(b.dataset.g)]?.rows[Number(b.dataset.r)];
        const st = house._st(r?.id);
        const na = !st || st.state === "unavailable";
        const on = !na && st.state === "on";
        b.classList.toggle("on", on);
        b.classList.toggle("na", na);
        b.disabled = na;
        b.setAttribute("aria-checked", String(on));
      }
      if (cur === "doors") {
        const sp = sc.querySelector<HTMLImageElement>(".c9stat");
        const u = sp ? statusPicture(house._st(statusPic)) : null;
        if (sp && u && sp.getAttribute("src") !== u) sp.src = u;
        for (const el of sc.querySelectorAll(".pt")) {
          const id = PART[String(el.getAttribute("data-p"))];
          el.classList.toggle("none", !id);
          el.classList.toggle("open", !!id && house._st(id)?.state === "on");
        }
        const lb = sc.querySelector<HTMLElement>(".c9lock");
        if (lb) {
          lb.hidden = un === null;
          lb.classList.toggle("c3alert", !!un);
          setIcon(lb.querySelector("ha-icon"), house.icons.of(un ? "car_unlocked" : "car_locked"));
        }
        const words = drawn
          ? opn.map((k) => partWord(k))
          : opn.map((id) => openWord(or(attrStr(house._st(id), "friendly_name"), id), cname));
        const sayEl = sc.querySelector(".c9say");
        setText(sayEl, doorsSay(un, words));
        sayEl?.classList.toggle("c3alert", !!un || !!opn.length);
        for (const r of sc.querySelectorAll<HTMLElement>("[data-o]")) {
          const o = house._st(listRows[Number(r.dataset.o)])?.state === "on";
          setText(r.querySelector(".crv"), o ? t("open") : t("closed"));
          r.classList.toggle("c3alert", o);
        }
      }
      if (cur === "car") {
        const sw = pid(c.software);
        const rc = pid(c.reachable);
        setText(
          sc.querySelector(".c9foot"),
          [
            sw && t("software", { v: house._fmt(sw, "–") }),
            rc && (house._st(rc)?.state === "on" ? t("online") : t("offline")),
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
    };
    return draw;
  }
}
