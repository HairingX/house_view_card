/**
 * The controls in the card's corners and their panels: a compass of the house's sides with the
 * actions for each, a plain list of actions, or the heating history. A panel slides the house
 * aside only as far as what it picks out needs.
 *
 * @packageDocumentation
 */

import { html, svg } from "lit";
import { attr } from "../core/hass.ts";
import { nonEmpty, or, text, yaml } from "../core/values.ts";
import {
  controlActions,
  controlCorner,
  controlCovers,
  controlItems,
  controlName,
  controlProblem,
  controlShown,
  controlSteps,
  isCompass,
  panelKind,
  ringArc,
  ringPoint,
  RING_R,
  sideArc,
  sideVector,
  slideAway,
  sunVector,
  targetText,
  type Box,
} from "../model/controls.ts";
import { HouseViewCard } from "./card.ts";
import { HeatHistory } from "./heat.ts";
import { paint } from "./lit.ts";
import type { ControlFab, OpenPanel } from "./types.ts";

const EASE = "cubic-bezier(.2, .7, .2, 1)";
/** The sun's rays, every 45 degrees. */
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const methods: Pick<
  HouseViewCard,
  | "_buildControls"
  | "_placeControls"
  | "_ctlItems"
  | "_runItems"
  | "_closeCPanel"
  | "_padFor"
  | "_panFor"
  | "_openHeat"
  | "_ctlCovers"
  | "_ctlHl"
  | "_openCPanel"
> &
  ThisType<HouseViewCard> = {
  _buildControls() {
    this._ctls = [];
    for (const ctl of this._config.controls) {
      const hist = ctl.type === "history";
      const problem = controlProblem(ctl);
      if (problem === "actions") {
        console.warn("house-view-card: control without actions", ctl);
        continue;
      }
      if (problem === "targets") {
        console.warn("house-view-card: compass control without targets", ctl);
        continue;
      }
      const name = controlName(ctl);
      const fab = document.createElement("button");
      fab.type = "button";
      fab.className = "cfab";
      fab.setAttribute("aria-label", name || "Actions");
      fab.title = name;
      this._icon(fab, nonEmpty(ctl.icon) ?? this._ic("button"));
      const c: ControlFab = { ctl, fab };
      fab.addEventListener("click", () => {
        if (this._cpanel?.c === c) this._closeCPanel();
        else if (hist) void this._openHeat(c);
        else this._openCPanel(c);
      });
      this._ui.appendChild(fab);
      this._ctls.push(c);
    }
    this._card.addEventListener(
      "pointerdown",
      (e) => {
        const open = this._cpanel;
        if (!open) return;
        const p = e.composedPath();
        // The heat map's rooms and labels belong to the heating history's panel.
        const onMap =
          open.heat &&
          p.some(
            (n) =>
              n instanceof Element &&
              (n.classList.contains("hlab") || (n.tagName === "polygon" && !!n.closest(".hmap"))),
          );
        if (!p.includes(open.el) && !p.includes(open.c.fab) && !onMap) this._closeCPanel();
      },
      true,
    );
  },

  _placeControls() {
    const used: Record<string, number> = {};
    for (const c of this._ctls) {
      const show = controlShown(c.ctl, this._mode);
      c.fab.hidden = !show;
      if (!show) continue;
      const pos = nonEmpty(c.ctl.position) ?? "bottom-left";
      const [v, h] = controlCorner(pos);
      const n = (used[pos] = (used[pos] ?? -1) + 1);
      const st = c.fab.style;
      st.top = st.bottom = st.left = st.right = st.translate = "";
      st.setProperty(v === "top" ? "top" : "bottom", "12px");
      if (h === "center") {
        st.left = "50%";
        st.translate = `calc(-50% + ${String(n)} * (100% + 10px)) 0`;
      } else st.setProperty(h, `calc(12px + ${String(n)} * (100% + 10px))`);
      c.pos = [v, h];
    }
  },

  _ctlItems(ctl, side, act, depth = 0) {
    return controlItems(ctl, side, act, depth);
  },

  async _runItems(items) {
    for (const step of controlSteps(items)) {
      if (step.kind === "delay") await new Promise((r) => setTimeout(r, step.ms));
      else this._svc(step.domain, step.service, step.data);
    }
  },

  _closeCPanel() {
    if (this._cpanel?.heat) {
      const c = this._cpanel.c;
      this._cpanel = null;
      c.fab.classList.remove("on");
      this._heat?.close(true);
      return;
    }
    this._cpanel?.el.remove();
    this._cpanel?.c.fab.classList.remove("on");
    this._cpanel = null;
    this._ctlHl(null);
    this._panFor();
  },

  // A panel across the bottom takes the bottom from the house, any other the left side up to its
  // edge; the house glides into what is left.
  _padFor(el) {
    const before = JSON.stringify(this._uiPad);
    if (!el?.isConnected) this._uiPad = null;
    else {
      const c = this._card.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const full = r.width > c.width * 0.8;
      this._uiPad = full
        ? { left: 0, bottom: Math.max(0, Math.round(c.bottom - r.top + 8)) }
        : { left: Math.max(0, Math.round(r.right - c.left + 8)), bottom: 0 };
    }
    if (JSON.stringify(this._uiPad) === before) return;
    const st = this._stage;
    const a = st.getBoundingClientRect();
    this._layout();
    const b = st.getBoundingClientRect();
    if (a.width && b.width && !this._roomOpen && !reducedMotion())
      st.animate(
        [
          {
            transformOrigin: "0 0",
            translate: `${String(a.left - b.left)}px ${String(a.top - b.top)}px`,
            scale: String(a.width / b.width),
          },
          { transformOrigin: "0 0", translate: "0 0", scale: "1" },
        ],
        { duration: 350, easing: EASE },
      );
  },

  // An action panel lies over the house; the house slides, never shrinks, only when something the
  // panel picks out would be under it.
  _panFor() {
    if (!(this._stage instanceof HTMLElement)) return;
    const st = this._stage;
    const pn = this._cpanel && !this._cpanel.heat ? this._cpanel.el : null;
    let to: [number, number] = [0, 0];
    if (pn?.isConnected && !this._roomOpen) {
      // Measured with the house in its own place (a slide may be on its way) and the panel as laid
      // out (it pops in scaled).
      const now = getComputedStyle(st).translate.split(" ").map(parseFloat);
      const x0 = or(now[0], 0);
      const y0 = or(now[1], 0);
      const o = pn.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
      const m = 12;
      const c = this._card.getBoundingClientRect();
      const p: Box = {
        l: o.left + pn.offsetLeft - m,
        r: o.left + pn.offsetLeft + pn.offsetWidth + m,
        t: o.top + pn.offsetTop - m,
        b: o.top + pn.offsetTop + pn.offsetHeight + m,
      };
      const hl = this._coverEls
        .filter((x) => x.b.classList.contains("hl"))
        .map((x) => x.b.getBoundingClientRect())
        .filter((r) => r.width)
        .map((r) => ({ l: r.left - x0, r: r.right - x0, t: r.top - y0, b: r.bottom - y0 }));
      to = slideAway(p, hl, c);
    }
    const v = to[0] || to[1] ? `${String(Math.round(to[0]))}px ${String(Math.round(to[1]))}px` : "";
    if (st.style.translate === v) return;
    if (!st.style.transform) st.style.transition = reducedMotion() ? "" : `translate .35s ${EASE}`;
    st.style.translate = v;
  },

  _openHeat(c) {
    this._closeCPanel();
    if (!this._heat) {
      const heat = new HeatHistory(this);
      heat.onclose = () => {
        if (this._cpanel?.heat) {
          this._cpanel.c.fab.classList.remove("on");
          this._cpanel = null;
        }
      };
      this._heat = heat;
    }
    this._heat.open(c.ctl);
    const el = this._heat.el;
    if (el) {
      const open: OpenPanel = { el, c, heat: true };
      this._cpanel = open;
      c.fab.classList.add("on");
    }
    return Promise.resolve();
  },

  _ctlCovers(ctl, sd) {
    return controlCovers(ctl, sd, this._hass?.states ?? {});
  },

  _ctlHl(set) {
    for (const { c, b, door } of this._coverEls) {
      const on = !!set && [c.entity, c.top, c.bottom].some((id) => id && set.has(id));
      b.classList.toggle("hl", on);
      b.classList.toggle("dim", !!set && set.size > 0 && !on);
      if (door) door.svg.classList.toggle("dim", b.classList.contains("dim"));
    }
  },

  _openCPanel(c) {
    this._closeCPanel();
    const m = this._m;
    const ctl = c.ctl;
    const targets = yaml(ctl.targets);
    const compass = isCompass(ctl);
    const sides = compass ? Object.keys(targets).filter((k) => k !== "all") : [];
    const cr = this._card.getBoundingClientRect();
    const sr = this._stage.getBoundingClientRect();
    const kind = panelKind(this._compact, cr, sr);
    const pn = document.createElement("div");
    pn.className = `cpanel ${kind}${compass ? "" : " plain"}`;
    if (kind === "pop") {
      const [v, h] = c.pos ?? ["bottom", "left"];
      const fr = c.fab.getBoundingClientRect();
      const y = `${String((v === "top" ? fr.bottom - cr.top : cr.bottom - fr.top) + 12)}px`;
      if (v === "top") pn.style.top = y;
      else pn.style.bottom = y;
      if (h === "right") pn.style.right = `${String(cr.right - fr.right)}px`;
      else pn.style.left = `${String(Math.max(12, fr.left - cr.left))}px`;
    }
    const tgt = document.createElement("div");
    tgt.className = "tgt";
    const big = document.createElement("div");
    big.className = "big";
    let side: string | null = null;
    const name = controlName(ctl);
    const abtn = controlActions(ctl).map((a) => {
      const b = document.createElement("button");
      b.type = "button";
      this._icon(b, nonEmpty(a.icon) ?? this._ic("action"), nonEmpty(a.color) ?? undefined);
      const l = document.createElement("span");
      l.textContent = text(or(a.name, or(a.id, "")));
      b.appendChild(l);
      b.addEventListener("click", () => {
        const items = this._ctlItems(ctl, side, a);
        if (!items.length) return;
        this._ok(b);
        setTimeout(() => {
          this._closeCPanel();
        }, 900);
        void this._runItems(items);
      });
      big.appendChild(b);
      return [a, b] as const;
    });
    if (compass) {
      const ang = (v: readonly number[]): number => this._screenAngle(v);
      const [vx0 = 0, vy0 = 0, vx1 = 1, vy1 = 1] = m.view ?? [0, 0, 1, 1];
      const vw = vx1 - vx0;
      const vh = vy1 - vy0;
      const mini = document.createElement("div");
      mini.className = "mini";
      const sun = this._hass?.states["sun.sun"];
      const az = Number(attr(sun, "azimuth"));
      const up = sun?.state === "above_horizon";
      paint(
        mini,
        html`<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r=${RING_R} fill="none" stroke="#ffffff30" stroke-width=".8" stroke-dasharray="1.5 2.5"/><path class="arc" d="" fill="none" stroke="#f2b45c" stroke-width="2.4" stroke-linecap="round"/></svg>`,
      );
      const mh = document.createElement("button");
      mh.type = "button";
      mh.className = "mh";
      mh.setAttribute("aria-label", "All");
      mh.style.aspectRatio = `${String(m.width * vw)} / ${String(m.height * vh)}`;
      paint(
        mh,
        html`<div class="mw" style=${`left:${String((-vx0 / vw) * 100)}%;top:${String((-vy0 / vh) * 100)}%;width:${String(100 / vw)}%;height:${String(100 / vh)}%`}><img src=${this._img(m.day)} alt=""></div>`,
      );
      mini.appendChild(mh);
      if (Number.isFinite(az)) {
        const [x, y] = ringPoint(ang(sunVector(az)), RING_R + 8);
        const s2 = document.createElement("div");
        s2.className = "sun";
        s2.style.left = `${String(x)}%`;
        s2.style.top = `${String(y)}%`;
        paint(
          s2,
          up
            ? html`<svg viewBox="0 0 30 30"><g stroke="#ffd166" stroke-width="2.2" stroke-linecap="round">${RAYS.map((d) => svg`<line x1="15" y1="2.5" x2="15" y2="6" transform=${`rotate(${String(d)} 15 15)`}/>`)}</g><circle cx="15" cy="15" r="6.5" fill="#ffd166"/></svg>`
            : html`<svg viewBox="0 0 30 30"><path d="M19 5a10 10 0 1 0 6 16A8 8 0 0 1 19 5z" fill="#c9d6ff"/></svg>`,
        );
        mini.appendChild(s2);
      }
      const dbtn: [string, HTMLButtonElement][] = [];
      const select = (sd: string): void => {
        side = sd;
        mh.classList.toggle("sel", sd === "all");
        for (const [d, b] of dbtn) b.classList.toggle("sel", d === sd);
        const arc = mini.querySelector(".arc");
        const vec = sideVector(sd);
        if (sd !== "all") {
          if (vec) arc?.setAttribute("d", sideArc(ang(vec)));
        } else arc?.setAttribute("d", ringArc());
        const hl = this._ctlCovers(ctl, sd);
        const n = this._coverEls.filter(({ c: cv }) =>
          [cv.entity, cv.top, cv.bottom].some((id) => id && hl.has(id)),
        ).length;
        tgt.textContent = targetText(name, sd, n);
        this._ctlHl(hl);
        if (this._cpanel?.el === pn) this._panFor();
        for (const [a, b] of abtn) b.disabled = !this._ctlItems(ctl, sd, a).length;
      };
      for (const d of sides) {
        const vec = sideVector(d);
        if (!vec) {
          console.warn(`house-view-card: unknown direction ${d}`);
          continue;
        }
        const [x, y] = ringPoint(ang(vec));
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dir";
        b.textContent = d.charAt(0).toUpperCase();
        b.setAttribute("aria-label", `${d} side`);
        b.style.left = `${String(x)}%`;
        b.style.top = `${String(y)}%`;
        b.addEventListener("click", () => {
          select(d);
        });
        mini.appendChild(b);
        dbtn.push([d, b]);
      }
      if (targets.all)
        mh.addEventListener("click", () => {
          select("all");
        });
      else mh.disabled = true;
      pn.append(mini, tgt, big);
      const first = targets.all ? "all" : sides[0];
      if (first !== undefined) select(first);
    } else {
      tgt.textContent = name;
      pn.append(tgt, big);
      for (const [a, b] of abtn) b.disabled = !this._ctlItems(ctl, null, a).length;
    }
    this._ui.appendChild(pn);
    this._cpanel = { el: pn, c };
    c.fab.classList.add("on");
    this._panFor();
  },
};

Object.assign(HouseViewCard.prototype, methods);
