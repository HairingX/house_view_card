/**
 * The controls in the card's corners and their panels: a compass of the house's sides with the
 * actions for each, a plain list of actions, or the heating history. A panel slides the house
 * aside only as far as what it picks out needs.
 *
 * @packageDocumentation
 */

import { html, svg } from "lit";
import { attr } from "../core/hass.ts";
import { nonEmpty, or, text, yaml, type Yaml } from "../core/values.ts";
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
  sideName,
  targetText,
  doName,
  type Box,
} from "../model/controls.ts";
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import { HeatHistory } from "./heat.ts";
import { paint } from "./lit.ts";
import type { ControlFab, OpenPanel } from "./types.ts";
import { warn } from "../core/log.ts";
import { t } from "../core/i18n.ts";

const EASE = "cubic-bezier(.2, .7, .2, 1)";
/** The sun's rays, every 45 degrees. */
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The controls in the card's corners, and the panel or heating history open from one of them. */
export class Controls {
  readonly #house: HouseView;
  /** Every control's button, as built. */
  buttons: ControlFab[] = [];
  /** The open panel or heating history, if any. */
  panel: OpenPanel | null = null;
  #heat: HeatHistory | undefined;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** The heating history, once it has been opened. */
  get heat(): HeatHistory | undefined {
    return this.#heat;
  }

  /** Builds a button for each control in the YAML, and closes the open panel on a tap beside it. */
  build(): void {
    this.buttons = [];
    for (const ctl of this.#house._config.controls) {
      const hist = ctl.type === "history";
      const problem = controlProblem(ctl);
      if (problem === "actions") {
        warn("controls: a control has no actions", ctl);
        continue;
      }
      if (problem === "targets") {
        warn("controls: a compass control has no targets", ctl);
        continue;
      }
      const name = controlName(ctl);
      const fab = document.createElement("button");
      fab.type = "button";
      fab.className = "cfab";
      fab.setAttribute("aria-label", name || t("actions"));
      fab.title = name;
      this.#house.icons.draw(fab, nonEmpty(ctl.icon) ?? this.#house.icons.of("button"));
      const c: ControlFab = { ctl, fab };
      fab.addEventListener("click", () => {
        if (this.panel?.c === c) this.close();
        else if (hist) void this.openHeat(c);
        else this.open(c);
      });
      this.#house._ui.appendChild(fab);
      this.buttons.push(c);
    }
    this.#house._card.addEventListener(
      "pointerdown",
      (e) => {
        const open = this.panel;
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
        if (!p.includes(open.el) && !p.includes(open.c.fab) && !onMap) this.close();
      },
      true,
    );
  }

  /** Shows the open tab's controls, side by side in their corners. */
  place(): void {
    const used: Record<string, number> = {};
    for (const c of this.buttons) {
      const show = controlShown(c.ctl, this.#house._mode);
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
  }

  /** Carries out a list of actions in turn, waiting where it says so. */
  async run(items: readonly unknown[]): Promise<void> {
    for (const step of controlSteps(items)) {
      if (step.kind === "delay") await new Promise((r) => setTimeout(r, step.ms));
      else this.#house._svc(step.domain, step.service, step.data);
    }
  }

  /** Closes the open panel, or the heating history. */
  close(): void {
    if (this.panel?.heat) {
      const c = this.panel.c;
      this.panel = null;
      c.fab.classList.remove("on");
      this.#heat?.close(true);
      return;
    }
    this.panel?.el.remove();
    this.panel?.c.fab.classList.remove("on");
    this.panel = null;
    this.highlight(null);
    this.pan();
  }

  /**
   * Gives the house what a panel leaves of the card: a panel across the bottom takes the bottom,
   * any other the left side up to its edge, and the house glides into the rest. Without a panel in
   * the page, the house has it all back.
   */
  pad(el: HTMLElement | null): void {
    const before = JSON.stringify(this.#house._uiPad);
    if (!el?.isConnected) this.#house._uiPad = null;
    else {
      const c = this.#house._card.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const full = r.width > c.width * 0.8;
      this.#house._uiPad = full
        ? { left: 0, bottom: Math.max(0, Math.round(c.bottom - r.top + 8)) }
        : { left: Math.max(0, Math.round(r.right - c.left + 8)), bottom: 0 };
    }
    if (JSON.stringify(this.#house._uiPad) === before) return;
    const st = this.#house._stage;
    const a = st.getBoundingClientRect();
    this.#house._layout();
    const b = st.getBoundingClientRect();
    if (a.width && b.width && !this.#house.rooms.current && !reducedMotion())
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
  }

  /**
   * Slides the house from under the open action panel, which lies over it: never shrinks it, and
   * slides it only as far as what the panel picks out needs.
   */
  pan(): void {
    if (!(this.#house._stage instanceof HTMLElement)) return;
    const st = this.#house._stage;
    const pn = this.panel && !this.panel.heat ? this.panel.el : null;
    let to: [number, number] = [0, 0];
    if (pn?.isConnected && !this.#house.rooms.current) {
      // Measured with the house in its own place (a slide may be on its way) and the panel as laid
      // out (it pops in scaled).
      const now = getComputedStyle(st).translate.split(" ").map(parseFloat);
      const x0 = or(now[0], 0);
      const y0 = or(now[1], 0);
      const o = pn.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
      const m = 12;
      const c = this.#house._card.getBoundingClientRect();
      const p: Box = {
        l: o.left + pn.offsetLeft - m,
        r: o.left + pn.offsetLeft + pn.offsetWidth + m,
        t: o.top + pn.offsetTop - m,
        b: o.top + pn.offsetTop + pn.offsetHeight + m,
      };
      const hl = this.#house.covers.markers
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
  }

  /** Opens the heating history in place of a control's panel. */
  openHeat(c: ControlFab): Promise<void> {
    this.close();
    if (!this.#heat) {
      const heat = new HeatHistory(this.#house);
      heat.onclose = () => {
        if (this.panel?.heat) {
          this.panel.c.fab.classList.remove("on");
          this.panel = null;
        }
      };
      this.#heat = heat;
    }
    this.#heat.open(c.ctl);
    const el = this.#heat.el;
    if (el) {
      const open: OpenPanel = { el, c, heat: true };
      this.panel = open;
      c.fab.classList.add("on");
    }
    return Promise.resolve();
  }

  /** The curtains a control's side picks out. */
  targets(ctl: Yaml, sd: string): Set<string> {
    return controlCovers(ctl, sd, this.#house._hass?.states ?? {});
  }

  /** Picks out the given curtains on the house and dims the others; with none, neither. */
  highlight(set: Set<string> | null): void {
    for (const { c, b, door } of this.#house.covers.markers) {
      const on = !!set && [c.entity, c.top, c.bottom].some((id) => id && set.has(id));
      b.classList.toggle("hl", on);
      b.classList.toggle("dim", !!set && set.size > 0 && !on);
      if (door) door.svg.classList.toggle("dim", b.classList.contains("dim"));
    }
  }

  /** Opens a control's panel: a compass of the house's sides, or a plain list of actions. */
  open(c: ControlFab): void {
    this.close();
    const m = this.#house._m;
    const ctl = c.ctl;
    const targets = yaml(ctl.targets);
    const compass = isCompass(ctl);
    const sides = compass ? Object.keys(targets).filter((k) => k !== "all") : [];
    const cr = this.#house._card.getBoundingClientRect();
    const sr = this.#house._stage.getBoundingClientRect();
    const kind = panelKind(this.#house._compact, cr, sr);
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
      this.#house.icons.draw(
        b,
        nonEmpty(a.icon) ?? this.#house.icons.of("action"),
        nonEmpty(a.color) ?? undefined,
      );
      const l = document.createElement("span");
      l.textContent = text(or(a.name, or(doName(a.do), or(a.id, ""))));
      b.appendChild(l);
      b.addEventListener("click", () => {
        const items = controlItems(ctl, side, a);
        if (!items.length) return;
        answer(this.#house, b);
        setTimeout(() => {
          this.close();
        }, 900);
        void this.run(items);
      });
      big.appendChild(b);
      return [a, b] as const;
    });
    if (compass) {
      const ang = (v: readonly number[]): number => this.#house._screenAngle(v);
      const [vx0 = 0, vy0 = 0, vx1 = 1, vy1 = 1] = m.view ?? [0, 0, 1, 1];
      const vw = vx1 - vx0;
      const vh = vy1 - vy0;
      const mini = document.createElement("div");
      mini.className = "mini";
      const sun = this.#house._hass?.states["sun.sun"];
      const az = Number(attr(sun, "azimuth"));
      const up = sun?.state === "above_horizon";
      paint(
        mini,
        html`<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r=${RING_R} fill="none" stroke="#ffffff30" stroke-width=".8" stroke-dasharray="1.5 2.5"/><path class="arc" d="" fill="none" stroke="#f2b45c" stroke-width="2.4" stroke-linecap="round"/></svg>`,
      );
      const mh = document.createElement("button");
      mh.type = "button";
      mh.className = "mh";
      mh.setAttribute("aria-label", t("all"));
      mh.style.aspectRatio = `${String(m.width * vw)} / ${String(m.height * vh)}`;
      paint(
        mh,
        html`<div class="mw" style=${`left:${String((-vx0 / vw) * 100)}%;top:${String((-vy0 / vh) * 100)}%;width:${String(100 / vw)}%;height:${String(100 / vh)}%`}><img src=${this.#house._img(m.day)} alt=""></div>`,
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
        const hl = this.targets(ctl, sd);
        const n = this.#house.covers.markers.filter(({ c: cv }) =>
          [cv.entity, cv.top, cv.bottom].some((id) => id && hl.has(id)),
        ).length;
        tgt.textContent = targetText(name, sd, n);
        this.highlight(hl);
        if (this.panel?.el === pn) this.pan();
        for (const [a, b] of abtn) b.disabled = !controlItems(ctl, sd, a).length;
      };
      for (const d of sides) {
        const vec = sideVector(d);
        if (!vec) {
          warn(`controls: no direction called ${d}`);
          continue;
        }
        const [x, y] = ringPoint(ang(vec));
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dir";
        b.textContent = d.charAt(0).toUpperCase();
        b.setAttribute("aria-label", sideName(d));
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
      for (const [a, b] of abtn) b.disabled = !controlItems(ctl, null, a).length;
    }
    this.#house._ui.appendChild(pn);
    this.panel = { el: pn, c };
    c.fab.classList.add("on");
    this.pan();
  }
}
