/**
 * The charger's parts of a window: its hero, this session, the charge mode, the cost, the
 * settings, and "More about the charger".
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { attr, domainOf } from "../../core/hass.ts";
import type { HassEntity } from "../../core/hass.ts";
import type { Yaml } from "../../core/values.ts";
import { isYaml, list, nonEmpty, num, or, yaml } from "../../core/values.ts";
import { duration, groups, scalar, shown, type Group } from "../../model/ev.ts";
import type { HouseView } from "../card.ts";
import { answer } from "../press.ts";
import { nodes, paint } from "../lit.ts";
import type { Ctx } from "../windows.ts";
import type { Ev } from "./charger.ts";
import { all, one, oneOf } from "./dom.ts";
import type { ModeOption, Pending, Redraw, Shared } from "./types.ts";
import { t } from "../../core/i18n.ts";

function none(v: string | undefined): boolean {
  return v !== undefined && /^-?none-?$/i.test(v);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

const STATE_KINDS = ["lock", "cable", "open", "onoff", "yes", "plug", "online"];

/**
 * The charger's parts of a window, and the list of a device's values that a car's pane shows
 * too. Each part draws itself in the element given and gives what draws it again, or null when
 * the YAML leaves it out.
 */
export class ChargerParts {
  readonly #house: HouseView;
  readonly #ev: Ev;
  readonly #shared = new WeakMap<Ctx, Shared>();
  /** Ready by's energy last given to the charger, so that it is given once. */
  #lastAte: { k: string; t: number } | undefined;
  /** The energy Charge to just wrote, shown until the charger has it. */
  #goPend: { kwh: number; t: number } | undefined;
  /** The mode and the target the charger's energy was last given for. */
  #lastAim: string | undefined;
  /** "All other values" is open: kept as the list is drawn anew. */
  #restOpen = false;

  constructor(house: HouseView, ev: Ev) {
    this.#house = house;
    this.#ev = ev;
  }

  /**
   * Fills a folded list with the values of these groups, then every other value of the device;
   * gives what fills it again, which does nothing while it is folded.
   */
  list(
    det: HTMLDetailsElement,
    device: unknown,
    grps: readonly Group[],
    own: readonly (string | undefined)[],
  ): Redraw {
    const h = this.#house;
    const box = one(det, ".evlist");
    let sig = "";
    box.addEventListener("click", (e) => {
      const r = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-id]") : null;
      if (r) h._moreInfo(r.dataset.id);
    });
    return () => {
      if (!det.open) return;
      const st = this.#ev.states;
      const seen = new Set(own.filter((x): x is string => !!x));
      const warn = (kind: unknown, sid: string): boolean =>
        ((kind === "lock" || kind === "cable") && !!this.#ev.unlocked(sid)) ||
        (kind === "open" && st[sid]?.state === "on");
      const parts: TemplateResult[] = [];
      for (const [title, rows] of grps) {
        const body: TemplateResult[] = [];
        if ("phases" in rows) {
          // a small table, phase by phase
          const P = rows.phases;
          const cell = (k: unknown, kind: unknown): TemplateResult => {
            const sid = nonEmpty(k);
            if (!sid || !st[sid]) return html`<td></td>`;
            seen.add(sid);
            return html`<td data-id="${sid}">${String(this.#ev.value(sid, kind))}</td>`;
          };
          if (
            !P.rows.some(([, ks]) =>
              ks.some((k) => {
                const sid = nonEmpty(k);
                return !!sid && !!st[sid];
              }),
            )
          )
            continue;
          body.push(
            html`<table class="evph"><tr><th></th>${P.cols.map((c) => html`<th>${String(c)}</th>`)}</tr>${P.rows.map(([lab, ks, kind]) => html`<tr><th>${lab}</th>${ks.map((k) => cell(k, kind))}</tr>`)}</table>`,
          );
        } else
          for (const [sid, label, kind] of rows) {
            const s: HassEntity | undefined = sid === undefined ? undefined : st[sid];
            if (!sid || !s) continue;
            seen.add(sid);
            const v = this.#ev.value(sid, kind);
            if (kind === "pairs") {
              // "Cable: 32, Max charging Current: 16, ..." is a row each
              const pairs = s.state
                .split(/,\s*/)
                .map((p) => p.split(/:\s*/))
                .filter((p) => p.length === 2);
              if (pairs.length) {
                for (const [a = "", b = ""] of pairs)
                  body.push(
                    html`<div class="r" data-id="${sid}"><span>${String(label)} · ${a.replace(/^current-limit\s*/i, "").trim()}</span><b>${b}${/^\d+$/.test(b) ? " A" : ""}</b></div>`,
                  );
                continue;
              }
            }
            // a state: since when
            const sn =
              STATE_KINDS.includes(String(kind)) || sid.startsWith("lock.")
                ? h.markers.since(s)
                : "";
            const name = shown(label) || shown(attr(s, "friendly_name")) || sid;
            body.push(
              html`<div class="r${warn(kind, sid) ? " w" : ""}" data-id="${sid}"><span>${name}${sn ? html`<small class="sn">${sn}</small>` : nothing}</span><b>${String(v)}</b></div>`,
            );
          }
        if (body.length) parts.push(html`<h5>${title}</h5><div class="grp">${body}</div>`);
      }
      const devKey = nonEmpty(device);
      const ents = h._hass?.entities ?? {};
      const dev = devKey === null ? undefined : ents[devKey]?.device_id;
      const rest = !dev
        ? []
        : Object.keys(ents)
            .filter(
              (x) =>
                ents[x]?.device_id === dev &&
                st[x] &&
                !seen.has(x) &&
                !/^(button|update|image|automation|event|scene)\./.test(x),
            )
            .sort();
      if (rest.length) {
        const dn = (x: string): string => shown(attr(st[x], "friendly_name")) || x;
        parts.push(
          html`<details class="rest" ?open=${this.#restOpen}><summary>${t("allOtherValues", { n: rest.length })}</summary><div class="grp">${rest.map((x) => html`<div class="r" data-id="${x}"><span>${dn(x)}</span><b>${String(this.#ev.value(x))}</b></div>`)}</div></details>`,
        );
      }
      const holder = document.createElement("div");
      holder.append(nodes(parts));
      const inner = holder.innerHTML;
      if (inner !== sig) {
        const ro = box.querySelector("details.rest");
        if (ro instanceof HTMLDetailsElement) this.#restOpen = ro.open;
        sig = inner;
        box.replaceChildren(...holder.childNodes);
        box.querySelector("details.rest")?.addEventListener("toggle", (e) => {
          if (e.target instanceof HTMLDetailsElement) this.#restOpen = e.target.open;
        });
      }
    };
  }

  /** What the charger's parts in one window share: made once for the window. */
  shared(c: Ctx): Shared {
    const h = this.#house;
    const known = this.#shared.get(c);
    if (known) return known;
    const g = h._config.ev?.charger ?? {};
    const M: Record<string, ModeOption> = { now: "3", price: "4", ready: "5" };
    for (const [k, v] of Object.entries(yaml(g.modes)))
      M[k] = v === undefined || v === null || v === false ? v : scalar(v);
    const F: Record<string, string> = { neutral: "0", off: "1", on: "2" };
    for (const [k, v] of Object.entries(yaml(g.force_states))) F[k] = String(v);
    const sel = (id: unknown, option: unknown): void => {
      const key = nonEmpty(id);
      if (key) h._svc(domainOf(key), "select_option", { entity_id: key, option: String(option) });
    };
    const setNum = (id: unknown, value: number): void => {
      const key = nonEmpty(id);
      if (key) h._svc(domainOf(key), "set_value", { entity_id: key, value });
    };
    // what was just chosen is shown at once; the charger confirms it a moment later, or after
    // 15 s the old value comes back
    const pend = new Map<string, Pending>();
    const eff = (k: string, id: unknown): string | undefined => {
      const p = pend.get(k);
      const s = h._st(nonEmpty(id))?.state;
      if (p && Date.now() - p.t < 15000 && s !== p.v) return p.v;
      pend.delete(k);
      return s;
    };
    const setP = (k: string, v: string | number): void => {
      pend.set(k, { v: String(v), t: Date.now() });
    };
    // Ready by without an automation of one's own: the card gives the charger what the car misses
    // to its target (ready_energy_write: false leaves that to the automation)
    const readyEnergy = (tgt?: number): void => {
      if (g.ready_energy_write === false) return;
      const r =
        tgt !== undefined && Number.isFinite(tgt) ? tgt : h._num(nonEmpty(g.ready_override));
      const p = this.#ev.plan(r > 0 ? r : NaN);
      if (!(p && Number.isFinite(p.need) && p.need > 0)) return;
      // once, not again on the redraw it causes
      const k = p.gross.toFixed(2);
      const la = this.#lastAte;
      if (la?.k === k && Date.now() - la.t < 5000) return;
      this.#lastAte = { k, t: Date.now() };
      this.#ev.setKwh(g.ready_energy, p.gross);
    };
    const down = (): boolean => {
      const n = this.#ev.chargerNow();
      return !n.st || n.st === "unavailable";
    };
    const pu = (): string =>
      shown(g.max_price_unit) ||
      shown(attr(h._st(nonEmpty(g.max_price)), "unit_of_measurement"), "¢") + "/kWh";
    const s: Shared = { g, M, F, sel, num: setNum, pend, eff, setP, readyEnergy, down, pu };
    this.#shared.set(c, s);
    return s;
  }

  /** The charger's hero: what it does, its power, Force and Pause, and a fault. */
  hero(c: Ctx, el: HTMLElement): Redraw {
    const h = this.#house;
    const S = this.shared(c);
    const { g, F, sel, eff, setP } = S;
    paint(
      el,
      html`<div class="evhero"><div class="evtop"><div class="evbig"><span class="evico"></span><div><b class="st"></b><small class="why"></small></div></div><div class="evkw"><b></b></div></div>
        <div class="evovr" hidden><div class="seg3"><button type="button" data-f="neutral">${t("normal")}</button><button type="button" data-f="on">⚡ ${t("force")}</button><button type="button" data-f="off">⏸ ${t("pause")}</button></div><small class="ovn"></small></div></div>
      <div class="everr" hidden></div>`,
    );
    // an icon, or a picture: a logo, an entity's picture
    h.icons.draw(one(el, ".evico"), nonEmpty(g.icon) ?? h.icons.of("charger"));
    const ovr = one(el, ".evovr");
    ovr.hidden = !g.force;
    for (const b of all(ovr, "button[data-f]"))
      b.addEventListener("click", () => {
        const v = F[String(b.dataset.f)];
        answer(h, b);
        sel(g.force, v);
        setP("force", String(v));
        c.redraw();
      });
    return () => {
      const n = this.#ev.chargerNow();
      const st = n.st || t("unavailableState");
      const down = S.down();
      one(el, ".st").textContent = st.replace(/_/g, " ");
      const reason = nonEmpty(g.reason);
      one(el, ".why").textContent = down
        ? t("chargerDown")
        : h._fmt(reason) && !none(h._st(reason)?.state)
          ? h._fmt(reason)
          : "";
      one(el, ".evhero").className = "evhero" + (n.charging ? " on" : n.connected ? " mid" : "");
      one(el, ".evkw b").textContent = Number.isFinite(n.w) ? (n.w / 1000).toFixed(1) + " kW" : "–";
      const fs = eff("force", g.force);
      ovr.classList.toggle("off", down);
      for (const b of all(ovr, "button[data-f]"))
        b.classList.toggle("cur", F[String(b.dataset.f)] === (fs ?? F.neutral));
      ovr.className =
        "evovr" + (fs === F.on ? " on" : fs === F.off ? " pause" : "") + (down ? " off" : "");
      one(ovr, ".ovn").textContent = fs === F.on ? t("forceOn") : fs === F.off ? t("forceOff") : "";
      const errId = nonEmpty(g.error);
      const err = h._st(errId)?.state;
      const eb = one(el, ".everr");
      eb.hidden = !err || none(err) || err === "unavailable";
      eb.textContent = eb.hidden ? "" : "⚠ " + h._fmt(errId);
    };
  }

  /** This session: its energy, its cost and when it started, while a car is connected. */
  session(_c: Ctx, el: HTMLElement): Redraw {
    const h = this.#house;
    const g = h._config.ev?.charger ?? {};
    const sess = document.createElement("div");
    sess.className = "evsess";
    el.appendChild(sess);
    const sE = this.#ev.tile(sess, t("thisSession"), "", "", nonEmpty(g.session_energy));
    const sC = this.#ev.tile(sess, t("sessionCost"), "", "", nonEmpty(g.cost_total));
    const sT = this.#ev.tile(sess, t("started"), "", "", nonEmpty(g.session_start));
    return () => {
      const n = this.#ev.chargerNow();
      sess.hidden = !n.connected;
      if (!n.connected) return;
      sE(h._fmt(nonEmpty(g.session_energy)));
      const c0 = h._num(nonEmpty(g.session_start_cost));
      const ct = h._num(nonEmpty(g.cost_total));
      sC(
        Number.isFinite(c0) && Number.isFinite(ct)
          ? (ct - c0).toFixed(2) +
              " " +
              shown(attr(h._st(nonEmpty(g.cost_total)), "unit_of_measurement"))
          : "",
      );
      const t0 = h._st(nonEmpty(g.session_start))?.state;
      const d = t0 ? new Date(t0.replace(" ", "T")) : null;
      const ok = !!d && !isNaN(d.getTime());
      sT(
        ok ? d.toLocaleTimeString(this.#ev.lang, { hour: "2-digit", minute: "2-digit" }) : "",
        ok
          ? d.toLocaleDateString(this.#ev.lang, {
              weekday: "short",
              day: "numeric",
              month: "short",
            })
          : "",
      );
    };
  }

  /** The price chart, of the block's own price sensor when it names one. */
  prices(c: Ctx, el: HTMLElement, x: Yaml): Redraw | null {
    const h = this.#house;
    // another price sensor than ev.prices, and its unit, when the block names one
    const cfg: Yaml = {
      ...(h._config.ev?.prices ?? {}),
      ...(x.entity ? { entity: x.entity } : {}),
      ...(x.unit ? { unit: x.unit } : {}),
    };
    if (!cfg.entity) return null;
    return this.#ev.prices.chart(
      el,
      () => {
        c.redraw();
      },
      cfg,
      x.cheapest !== false && !!h._config.ev?.cars.length,
    );
  }

  /** The charge mode, with what each mode is set by, and Charge to. */
  mode(c: Ctx, el: HTMLElement): Redraw {
    const h = this.#house;
    const S = this.shared(c);
    const { g, M, F, sel, eff, setP, readyEnergy } = S;
    const setNum = S.num;
    paint(
      el,
      html`<div class="evmc" hidden><h4>${t("chargeMode")}</h4><div class="card">
        <div class="seg"><button type="button" data-m="now"><b>${t("modeNow")}</b><small>${t("fullPower")}</small></button><button type="button" data-m="ready"><b>${t("readyBy")}</b><small class="vr">–</small></button><button type="button" data-m="price"><b>${t("belowPrice")}</b><small class="vp">–</small></button><button type="button" data-m="auto"><b>${t("auto")}</b><small>${t("comingSoon")}</small></button></div>
        <div class="opt now"><span>${t("modeNowHint")}</span></div>
        <div class="opt ready"><div class="rrow"><label>${t("readyAt2")} <input type="time" class="rt"></label><div class="rto rgo"><span>${t("chargeTo")}<small class="rgs"></small></span><div class="rga"><b class="rgav"></b><button type="button" class="rset">${t("change")}</button></div><div class="rgo2"><button type="button" class="c7st" data-d="-1" aria-label="${t("less")}">−</button><b class="rgv"></b><button type="button" class="c7st" data-d="1" aria-label="${t("more")}">+</button><button type="button" class="rclr" aria-label="${t("backToAutomatic")}">×</button></div></div></div><span class="rinfo"></span></div>
        <div class="opt price"><label>${t("chargeBelow")} <input type="number" class="mp" step="0.5"> <i class="mpu"></i></label><span>${t("comparedWith")}</span></div>
      </div></div>`,
    );
    const mc = one(el, ".evmc");
    mc.hidden = !g.mode;
    // a mode the charger does not have (modes: { price: null }) or cannot be set is left out
    const can: Readonly<Record<string, boolean>> = { ready: !!g.ready_time, price: !!g.max_price };
    for (const b of all(mc, ".seg button[data-m]")) {
      const m = String(b.dataset.m);
      const v = M[m];
      b.hidden = v === undefined || v === null || v === false || can[m] === false;
      b.toggleAttribute("disabled", v === "soon");
    }
    const plan = (): ReturnType<Ev["plan"]> => this.#ev.plan();
    // Charge to: the % this charge aims at. With ready_percent the card only shows and sets that
    // %; without it the card works it out from the charger's energy and writes the energy itself
    const goNow = (): {
      bat: number;
      cap: number | undefined;
      kwh: number | undefined;
      pct: number;
      lim: number;
      kw: number | undefined;
    } => {
      const p = plan();
      const k = p?.car;
      const bat = h._num(nonEmpty(k?.battery));
      const cap = p?.cap;
      const gp = this.#goPend;
      const kwh = this.#ev.kwh(g.ready_energy);
      const fromKwh =
        Number.isFinite(kwh) && cap !== undefined && cap > 0 && Number.isFinite(bat)
          ? bat + (kwh / cap) * 100
          : NaN;
      const rp = g.ready_percent ? Number(eff("rp", g.ready_percent)) : NaN;
      const lim = h._num(nonEmpty(k?.target));
      if (g.ready_percent)
        return {
          bat,
          cap,
          kwh: p?.gross,
          pct: rp > 0 ? (Number.isFinite(lim) ? Math.min(rp, lim) : rp) : lim,
          lim,
          kw: p?.kw,
        };
      const pct =
        gp && Date.now() - gp.t < 15000 && Math.abs(kwh - gp.kwh) > 0.05
          ? bat + (gp.kwh / Number(cap)) * 100
          : fromKwh;
      return { bat, cap, kwh, pct, lim, kw: p?.kw };
    };
    // Charge to: automatic, or overridden - Change sets the override to what it aims at now, − / +
    // move it, × goes back to automatic. Without an override helper the card steps the target
    const ovId = nonEmpty(g.ready_override);
    const ov = (): { v: number; step: number; lo: number; hi: number } => {
      const s = h._st(ovId);
      return {
        v: Number(eff("ov", ovId)),
        step: Number(attr(s, "step")) || 5,
        lo: Math.max(Number(attr(s, "min")) || 0, 5),
        hi: Math.min(Number(attr(s, "max")) || 100, 100),
      };
    };
    const ovOk = (): boolean => {
      const s = h._st(ovId);
      return !!(ovId && s && s.state !== "unavailable");
    };
    one(mc, ".rgo").addEventListener("click", (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const n = goNow();
      if (ovOk()) {
        // set at any time: how long it holds is the automation's
        const over = ov();
        const setOv = (v: number, b: Element | null): void => {
          setNum(ovId, v);
          setP("ov", v);
          answer(h, b);
          c.redraw();
        };
        const rset = target?.closest(".rset") ?? null;
        if (rset) {
          if (!Number.isFinite(n.pct)) return;
          const from = Math.round(n.pct / over.step) * over.step;
          setOv(Math.max(over.lo, Math.min(over.hi, from)), rset);
          return;
        }
        const rclr = target?.closest(".rclr") ?? null;
        if (rclr) {
          if (over.v > 0) setOv(0, rclr);
          return;
        }
        const b = target?.closest<HTMLElement>(".c7st") ?? null;
        if (!b || !(over.v > 0)) return;
        const v = Math.max(over.lo, Math.min(over.hi, over.v + over.step * Number(b.dataset.d)));
        if (v !== over.v) setOv(v, b);
        return;
      }
      const b = target?.closest<HTMLElement>(".c7st") ?? null;
      if (!b || !Number.isFinite(n.pct)) return;
      const to = Math.max(
        Math.ceil((n.bat || 0) / 5) * 5,
        Math.min(100, Math.round(n.pct / 5) * 5 + 5 * Number(b.dataset.d)),
      );
      if (to === Math.round(n.pct)) return;
      if (g.ready_percent) {
        // the automation turns it into the charger's energy
        setNum(g.ready_percent, to);
        setP("rp", to);
      } else {
        const kwh = Math.max(0, (Number(n.cap) * (to - n.bat)) / 100);
        this.#goPend = { kwh, t: Date.now() };
        this.#ev.setKwh(g.ready_energy, kwh);
      }
      answer(h, b);
      c.redraw();
    });
    for (const b of all(mc, ".seg button[data-m]"))
      b.addEventListener("click", () => {
        const m = String(b.dataset.m);
        const v = M[m];
        if (!v || v === "soon") return;
        answer(h, b);
        if (m === "ready") readyEnergy();
        sel(g.mode, v);
        setP("mode", v);
        // a mode chosen ends Force and Pause
        if (eff("force", g.force) !== F.neutral) {
          sel(g.force, F.neutral);
          setP("force", String(F.neutral));
        }
        c.redraw();
      });
    const rt = oneOf(mc, ".rt", HTMLInputElement);
    const mp = oneOf(mc, ".mp", HTMLInputElement);
    const pu = S.pu();
    one(mc, ".mpu").textContent = pu;
    rt.addEventListener("change", () => {
      // a cleared field gives "", which Number reads as midnight
      const [h, mi] = rt.value.split(":").map((x) => parseInt(x, 10));
      if (h !== undefined && Number.isFinite(h)) {
        const min = h * 60 + (mi !== undefined && !Number.isNaN(mi) ? mi : 0);
        this.#ev.setMinutes(g.ready_time, min);
        setP("att", min);
        readyEnergy();
        c.redraw();
      }
    });
    mp.addEventListener("change", () => {
      const v = parseFloat(mp.value);
      if (Number.isFinite(v)) {
        setNum(g.max_price, v);
        setP("awp", v);
        c.redraw();
      }
    });
    return () => {
      if (mc.hidden) return;
      const mode = eff("mode", g.mode);
      const fs = eff("force", g.force);
      const key = Object.keys(M).find((k) => M[k] === mode);
      const over = !!fs && fs !== F.neutral;
      mc.classList.toggle("off", S.down());
      for (const b of all(mc, ".seg button[data-m]"))
        b.classList.toggle("cur", b.dataset.m === key);
      for (const o of all(mc, ".opt")) o.hidden = !key || !o.classList.contains(key);
      // the panel's notch points at the chosen mode
      const cb = mc.querySelector(".seg button.cur");
      const card = one(mc, ".card");
      const op = mc.querySelector(".opt:not([hidden])");
      if (cb && op) {
        const a = cb.getBoundingClientRect();
        const o = op.getBoundingClientRect();
        if (o.width)
          card.style.setProperty(
            "--nx",
            String(a.left + a.width / 2 - o.left - op.clientLeft) + "px",
          );
      }
      card.classList.toggle("none", !cb);
      mc.classList.toggle("over", over);
      const pa = S.pend.get("att");
      let att: number;
      if (pa && Date.now() - pa.t < 15000 && String(this.#ev.minutes(g.ready_time)) !== pa.v)
        att = Number(pa.v);
      else {
        S.pend.delete("att");
        att = this.#ev.minutes(g.ready_time);
      }
      const active = h.shadowRoot?.activeElement;
      if (active !== rt && Number.isFinite(att))
        rt.value = `${pad(Math.floor(att / 60))}:${pad(att % 60)}`;
      one(mc, ".vr").textContent = Number.isFinite(att) ? rt.value : "–";
      const awp = Number(eff("awp", g.max_price));
      if (active !== mp && Number.isFinite(awp)) mp.value = String(awp);
      one(mc, ".vp").textContent = Number.isFinite(awp)
        ? `< ${String(awp)} ${String(pu.split("/")[0])}`
        : "–";
      // Charge to: where this charge takes the battery; under it the energy, and what is left
      // for cheap power
      const n0 = goNow();
      const go = one(mc, ".rgo");
      const hasOv = ovOk();
      const tv = hasOv ? ov() : null;
      const isOv = !!(tv && tv.v > 0);
      // overridden: the bar shows the override at once, before the charger has it
      const n = tv && isOv ? { ...n0, pct: tv.v } : n0;
      go.hidden = !(!!g.ready_percent || !!g.ready_energy || hasOv) || !Number.isFinite(n.pct);
      go.classList.toggle("ovr", isOv);
      // overridden until the first of ready_override_until's timers ends, when one runs
      const ends = list(g.ready_override_until)
        .map((id) => h._st(nonEmpty(id)))
        .filter((t) => t?.state === "active")
        .map((t) => Date.parse(String(attr(t, "finishes_at"))))
        .filter(Number.isFinite);
      let until = "";
      if (isOv && ends.length) {
        const endAt = Math.min(...ends);
        const d = new Date(endAt);
        const td = new Date();
        const dd = Math.round(
          (new Date(endAt).setHours(0, 0, 0, 0) - td.setHours(0, 0, 0, 0)) / 864e5,
        );
        until = `${
          dd === 0
            ? ""
            : dd === 1
              ? t("tomorrow") + " "
              : d.toLocaleDateString(this.#ev.lang, { weekday: "short" }) + " "
        }${d.toLocaleTimeString(this.#ev.lang, { hour: "2-digit", minute: "2-digit" })}`;
      }
      one(go, ".rgs").textContent = !hasOv
        ? ""
        : isOv
          ? until
            ? t("overrideUntil", { when: until })
            : t("override")
          : t("automatic");
      oneOf(go, ".rset", HTMLButtonElement).disabled = !Number.isFinite(n0.pct);
      one(go, ".rga").hidden = !hasOv || isOv;
      one(go, ".rgo2").hidden = hasOv && !isOv;
      one(go, ".rclr").hidden = !isOv;
      one(go, ".rgav").textContent = Number.isFinite(n0.pct)
        ? `${String(Math.min(100, Math.round(n0.pct)))} %`
        : "–";
      one(go, ".rgv").textContent = Number.isFinite(n.pct)
        ? `${String(Math.min(100, Math.round(n.pct)))} %`
        : "–";
      oneOf(go, '[data-d="1"]', HTMLButtonElement).disabled =
        tv && isOv ? tv.v >= tv.hi : !(n.pct < 99.5);
      oneOf(go, '[data-d="-1"]', HTMLButtonElement).disabled =
        tv && isOv ? tv.v <= tv.lo : !(n.pct > (n.bat || 0) + 0.5);
      const cap = Number(n.cap);
      const stops = Number.isFinite(n.lim) && n.pct > n.lim + 0.5;
      // above the target: room for cheap power, when topping up cheaply is on (cheap_topup)
      const room =
        h._st(nonEmpty(g.cheap_topup))?.state === "on" &&
        Number.isFinite(n.lim) &&
        cap > 0 &&
        n.pct < n.lim
          ? (cap * (n.lim - Math.max(n.pct, n.bat))) / 100
          : 0;
      // one bar instead of sentences: the battery now, what this charge adds, the room above it
      // for cheap power, the car's limit
      const pc = (v: number): number => Math.max(0, Math.min(100, v));
      const b0 = pc(n.bat);
      const b1 = pc(Math.min(n.pct, Number.isFinite(n.lim) ? n.lim : 100));
      const b2 = pc(Number.isFinite(n.lim) ? n.lim : b1);
      const tick = (v: number, t: string, cls: string): TemplateResult =>
        html`<i class="rk ${cls}" style="left:${v}%"><span>${t}</span></i>`;
      const kwh = n.kwh;
      const kw = n.kw;
      const unitWord = String(pu.split("/")[0]);
      paint(
        one(mc, ".rinfo"),
        !Number.isFinite(n.pct) || !Number.isFinite(n.bat)
          ? nothing
          : html`<div class="rbar"><i class="r0" style="width:${b0}%"></i><i class="r1" style="left:${b0}%;width:${b1 - b0}%"></i><i class="r2" style="left:${b1}%;width:${room > 0.05 ? b2 - b1 : 0}%"></i>
          ${tick(b0, `${String(Math.round(n.bat))} %`, "now")}${b1 - b0 >= 1 ? tick(b1, `${String(Math.round(b1))} %`, "to") : nothing}${b2 - b1 >= 4 ? tick(b2, `${String(Math.round(b2))} %`, "lim") : nothing}</div>
        <div class="rsum"><span>${kwh !== undefined && Number.isFinite(kwh) ? `${kwh.toFixed(1)} kWh${kw !== undefined && kw > 0 && kwh > 0.05 ? ` · ${duration((kwh / kw) * 60)}` : ""}` : ""}${stops ? ` · ${t("carStopsAtLimit")}` : ""}</span>${room > 0.05 ? html`<span class="rc">+${room.toFixed(1)} kWh ${Number.isFinite(awp) ? t("belowPriceOf", { p: awp, unit: unitWord }) : t("whenCheap")}</span>` : nothing}</div>`,
      );
      // without an automation of one's own: the target moved elsewhere, the charger's energy follows
      const p = plan();
      const aim = `${String(key)}|${String(p?.to)}`;
      const was = this.#lastAim;
      this.#lastAim = aim;
      if (key === "ready" && p && Number.isFinite(p.to) && was !== undefined && was !== aim)
        readyEnergy(p.to);
    };
  }

  /** What charging costs, by the costs the YAML lists; null without any. */
  cost(c: Ctx, el: HTMLElement): Redraw | null {
    const h = this.#house;
    const g = h._config.ev?.charger ?? {};
    const costs = list(g.costs).map(yaml);
    if (!costs.length) return null;
    paint(
      el,
      html`<details class="evmore evcost"><summary>${t("chargingCost")}</summary><div class="evgrid cost"></div></details>`,
    );
    const cd = oneOf(el, ".evcost", HTMLDetailsElement);
    const cg = one(el, ".cost");
    const cost = costs.map(
      (x) => [x, this.#ev.tile(cg, scalar(x.name), "", "", nonEmpty(x.cost))] as const,
    );
    // the same month last year, from Home Assistant's long-term statistics (kept for good when
    // the sensor has a state class); nothing is shown without them
    const lastYear = new Map<string, { v: number; u: string; label: string } | null>();
    const fetchLY = async (): Promise<void> => {
      for (const x of costs) {
        const price = nonEmpty(x.price);
        const hass = h._hass;
        if (!x.last_year || !price || lastYear.has(price) || !hass?.callWS) continue;
        lastYear.set(price, null);
        const now = new Date();
        const a = new Date(now.getFullYear() - 1, now.getMonth(), 1);
        const b = new Date(now.getFullYear() - 1, now.getMonth() + 1, 1);
        try {
          const r = await hass.callWS({
            type: "recorder/statistics_during_period",
            start_time: a.toISOString(),
            end_time: b.toISOString(),
            statistic_ids: [price],
            period: "day",
            types: ["state", "mean"],
          });
          const rows = isYaml(r) ? list(r[price]) : [];
          const last = rows[rows.length - 1];
          const row = yaml(last);
          const v = last ? (num(row.state) ?? row.mean) : NaN;
          if (typeof v === "number" && Number.isFinite(v)) {
            lastYear.set(price, {
              v,
              u: shown(attr(h._st(price), "unit_of_measurement")),
              label: a.toLocaleDateString(this.#ev.lang, { month: "short", year: "numeric" }),
            });
            c.redraw();
          }
        } catch {
          // no statistics: nothing to compare with
        }
      }
    };
    cd.open = h._pref("cost") === "1";
    cd.addEventListener("toggle", () => {
      h._pref("cost", cd.open ? "1" : "0");
      if (cd.open) void fetchLY();
    });
    if (cd.open)
      setTimeout(() => {
        void fetchLY();
      });
    return () => {
      for (const [x, set] of cost) {
        const energy = nonEmpty(x.energy);
        const price = nonEmpty(x.price);
        const e = h._num(energy);
        const ly = price === null ? undefined : lastYear.get(price);
        set(
          h._fmt(nonEmpty(x.cost)),
          [
            e > 0
              ? [h._fmt(energy), h._fmt(price) ? h._fmt(price) + "/kWh" : ""]
                  .filter(Boolean)
                  .join(" · ")
              : "",
            ly ? `${ly.label}: ${ly.v.toFixed(2)} ${ly.u}/kWh` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        );
      }
    };
  }

  /** The charger's settings: the top-up, the price limit and the daily target. */
  settings(c: Ctx, el: HTMLElement): Redraw {
    const h = this.#house;
    const S = this.shared(c);
    const { g, eff, setP } = S;
    paint(
      el,
      html`<details class="evmore evset" hidden><summary>${t("settings")}</summary><div class="evsetb">
        <button type="button" class="cr c7sw evtop" role="switch"><span class="crl">${t("topUp")}<small>${t("topUpHint")}</small></span><i class="tg"></i></button>
        <label class="rrow evprl"><span>${t("priceLimit")}<small>${t("priceLimitHint")}</small></span><span class="evpin"><input type="number" class="mp2" step="0.5"> <i class="mpu2"></i></span></label>
        <label class="rrow evday"><span>${t("chargeToDaily")}<small class="evdays"></small></span><span class="evpin"><input type="number" class="rp2" min="0" max="100"> <i>%</i></span></label></div></details>`,
    );
    const set = one(el, ".evset");
    const mp2 = oneOf(el, ".mp2", HTMLInputElement);
    const rp2 = oneOf(el, ".rp2", HTMLInputElement);
    // the daily target (ready_percent); Charge to sets an override for this charge
    rp2.addEventListener("change", () => {
      const s = h._st(nonEmpty(g.ready_percent));
      const v = Math.round(parseFloat(rp2.value));
      if (!Number.isFinite(v)) return;
      const to = Math.max(Number(attr(s, "min")) || 0, Math.min(Number(attr(s, "max")) || 100, v));
      S.num(g.ready_percent, to);
      setP("rp", to);
      c.redraw();
    });
    mp2.addEventListener("change", () => {
      const v = parseFloat(mp2.value);
      if (Number.isFinite(v)) {
        S.num(g.max_price, v);
        setP("awp", v);
        c.redraw();
      }
    });
    const top = one(set, ".evtop");
    top.addEventListener("click", () => {
      const topup = nonEmpty(g.cheap_topup);
      const st = h._st(topup);
      if (!st || st.state === "unavailable") return;
      h._svc("homeassistant", st.state === "on" ? "turn_off" : "turn_on", { entity_id: topup });
      answer(h, top);
    });
    return () => {
      const tu = h._st(nonEmpty(g.cheap_topup));
      const mx = h._st(nonEmpty(g.max_price));
      const awp = Number(eff("awp", g.max_price));
      const rp = g.ready_override ? h._st(nonEmpty(g.ready_percent)) : undefined;
      set.hidden = !tu && !mx && !rp;
      const active = h.shadowRoot?.activeElement;
      {
        const r = one(set, ".evday");
        r.hidden = !rp;
        if (rp) {
          const v = Number(eff("rp", g.ready_percent));
          const car = h._config.ev?.cars[this.#ev.planCar()];
          const lim = car ? this.#ev.carNow(car).target : NaN;
          rp2.step = String(Number(attr(rp, "step")) || 5);
          one(set, ".evdays").textContent = Number.isFinite(lim)
            ? t("zeroCarLimitOf", { p: Math.round(lim) })
            : t("zeroCarLimit");
          if (active !== rp2 && Number.isFinite(v)) rp2.value = String(v);
        }
      }
      {
        const b = one(set, ".evtop");
        const on = tu?.state === "on";
        b.hidden = !tu;
        b.classList.toggle("on", on);
        b.setAttribute("aria-checked", String(on));
      }
      {
        const r = one(set, ".evprl");
        r.hidden = !mx;
        if (mx) {
          one(set, ".mpu2").textContent = S.pu();
          if (active !== mp2 && Number.isFinite(awp)) mp2.value = String(awp);
        }
      }
    };
  }

  /** "More about the charger": the values of its groups and of its device. */
  more(_c: Ctx, el: HTMLElement): Redraw {
    const h = this.#house;
    const g = h._config.ev?.charger ?? {};
    paint(
      el,
      html`<details class="evmore"><summary>${t("moreAboutCharger")}</summary><div class="evlist"></div></details>`,
    );
    const more = oneOf(el, ".evmore", HTMLDetailsElement);
    const draw = this.list(more, or(g.device, g.status), groups(g.more), []);
    more.addEventListener("toggle", () => {
      draw();
    });
    return draw;
  }
}
