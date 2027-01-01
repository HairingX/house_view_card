/**
 * Windows a tap opens, put together in the YAML (`windows: { <name>: { title, hero, status,
 * blocks } }`, or tabs of them). The code only knows how to draw: a picture at the top (a hero), a
 * status line, and generic blocks; every entity comes from the YAML. Any hero or block takes
 * `visibility:` and a control `disabled_if:`, both in Home Assistant's own condition syntax.
 *
 * @packageDocumentation
 */

import { html, svg } from "lit";
import { or, list, type Yaml } from "../core/values.ts";
import type {
  Block,
  Conditions,
  Signal,
  WindowConfig,
  WindowPane,
  WindowTab,
} from "../config/windows.ts";
import { signalBars, statusOf } from "../model/windows.ts";
import { actionName, readAction } from "../config/actions.ts";
import type { HouseView } from "./card.ts";
import { answer, press } from "./press.ts";
import { add, nodes, paint } from "./lit.ts";
import { drawBlock } from "./windows/blocks.ts";
import { drawHero } from "./windows/heroes.ts";
import {
  CHEV,
  fillPics,
  kit,
  pic,
  pick,
  pickButton,
  ruleHolds,
  text,
  type Badge,
  type Ctx,
  type Draw,
  type Part,
  type Parts,
} from "./windows/kit.ts";
import { defaultTitle } from "./windows/days.ts";
import { roomsHeating } from "./windows/floor-heating.ts";
import { WINDOW_CSS } from "./windows/styles.ts";
import { warn } from "../core/log.ts";
import { t } from "../core/i18n.ts";

export type { Badge, Ctx, Draw, Part, Parts } from "./windows/kit.ts";

const heroes: Record<string, Part> = {};
const blocks: Record<string, Part> = {};
const badges: Record<string, Badge> = {};

/** A part by its name, never one of an object's own properties. */
function partOf<T>(parts: Readonly<Record<string, T>>, name: string): T | undefined {
  return Object.hasOwn(parts, name) ? parts[name] : undefined;
}

/** Adds parts of the card's own to every window: heroes, blocks, and badges. */
export function registerParts(p: Parts = {}): void {
  Object.assign(heroes, p.heroes ?? {});
  Object.assign(blocks, p.blocks ?? {});
  Object.assign(badges, p.badges ?? {});
}

/** How a window opens. */
export interface WindowOptions {
  /** The tab to open on, by its key. */
  readonly tab?: unknown;
  /** The address of a tab; by default `window:<name>:<key>`. */
  readonly key?: (k: string | null) => string;
  /** Classes for the window's box. */
  readonly cls?: string | readonly string[];
}

/** A hero or block in an element of its own, hidden while its `visibility:` does not hold. */
function wrap(
  c: Ctx,
  host: HTMLElement,
  cfg: { readonly visibility: Conditions },
  make: (el: HTMLElement) => Draw | null | undefined,
): Draw {
  const el = document.createElement("div");
  el.className = "wb";
  host.appendChild(el);
  const d =
    make(el) ??
    (() => {
      /* drawn once */
    });
  return () => {
    const vis = c.holds(cfg.visibility, true);
    el.hidden = !vis;
    if (vis) d();
  };
}

/** The blocks that draw their title themselves. */
const TITLED: readonly string[] = ["group", "timeline", "daily"];

function block(c: Ctx, host: HTMLElement, b: Block, name: string, w: WindowPane): Draw | null {
  let draw: (el: HTMLElement, folded: boolean) => Draw | null | undefined;
  if (b.type === "part") {
    const P = partOf(blocks, b.name);
    if (!P) {
      warn(`windows.${name}: no block called ${b.name}`);
      return null;
    }
    draw = (el) => P(c, el, b.options, w);
  } else
    // folded away, a block that draws its own title leaves it to the fold
    draw = (el, folded) =>
      drawBlock(c, el, folded && TITLED.includes(b.type) ? { ...b, title: "" } : b);
  const title = b.title ?? defaultTitle(b);
  return wrap(c, host, b, (el) => {
    // collapse: true folds the block away under its title (closed), collapse: open shows it
    // unfolded
    if (b.collapse && b.type !== "settings") {
      const d = document.createElement("details");
      d.className = "c9adv";
      d.open = b.collapse === "open";
      paint(
        d,
        html`<summary class="cr">${pic(or(b.icon, c.card.icons.of("section")), "cri")}<span class="crl">${text(or(title, ""))}</span><span class="crv"></span>${CHEV}</summary><div class="c9advb"></div>`,
      );
      el.appendChild(d);
      return draw(pick(d, ".c9advb"), true);
    }
    if (b.title && !TITLED.includes(b.type) && b.type !== "settings")
      el.prepend(nodes(html`<div class="wbh">${b.title}</div>`));
    return draw(el, false);
  });
}

/** The status line: the first rule that holds, else the default; and its action. */
function statusLine(
  c: Ctx,
  host: HTMLElement,
  rules: readonly Yaml[],
  more: () => readonly Yaml[],
): Draw {
  const { card, set } = c;
  const s = document.createElement("div");
  s.className = "pnst";
  paint(s, html`<i></i><span></span>`);
  host.appendChild(s);
  const al = document.createElement("div");
  al.className = "pnal";
  al.hidden = true;
  paint(al, html`<b></b><button type="button" class="pnbtn"></button>`);
  host.appendChild(al);
  const btn = pickButton(al, "button");
  let cur: Yaml | null = null;
  // the rule's tap_action; a protected one needs a hold, for what can't be undone. The tap comes
  // through the hold, as a finger's or a mouse's click is swallowed there; the keyboard's comes
  // as a click
  const run = (): void => {
    const action = readAction(cur?.tap_action);
    if (!action) return;
    card.markers.run(btn, undefined, {}, action, "tap");
    answer(card, btn);
  };
  const tap = (): void => {
    if (!cur?.protect) run();
  };
  btn.addEventListener("click", (e) => {
    if (e.detail === 0) tap();
  });
  press(card, btn, tap, () => {
    if (cur?.protect) run();
  });
  return () => {
    const hit = (x: Yaml): boolean => ruleHolds(c, x);
    // "Alarm: …", "Drying · 1,820 W"
    const line = (x: Yaml): string =>
      [x.text, x.value && c.ok(x.value) ? c.fmt(x.value) : ""]
        .filter(Boolean)
        .map(text)
        .join(c.st(x.value)?.attributes.unit_of_measurement ? " · " : ": ");
    const st = statusOf([...rules, ...more()], hit, line);
    const r = st.rule;
    cur = r;
    s.hidden = !st.text;
    s.className = st.cls;
    set(s.querySelector("span"), st.text);
    const action = r ? readAction(r.tap_action) : undefined;
    const label = r && action ? or(r.button, actionName(action)) : undefined;
    al.hidden = !label;
    if (r && label) {
      set(al.querySelector("b"), st.text);
      set(btn, label);
      al.classList.toggle("pnoff", r.level === "info");
    }
  };
}

/**
 * Opens a window: a status line, a hero and blocks; or tabs, each its own status, hero and
 * blocks under a title (and a badge beside it), only the chosen one built. Without a window it
 * opens Home Assistant's dialog of the entity given.
 */
export function openWindow(
  card: HouseView,
  name: string,
  w: WindowConfig | undefined,
  fallbackId: string | null | undefined,
  opts: WindowOptions = {},
): void {
  if (!w) {
    warn(`windows: no window called ${name}`);
    if (fallbackId) card._moreInfo(fallbackId);
    return;
  }
  const root = card.shadowRoot;
  if (root && !root.querySelector("style[data-windows]")) {
    const st = document.createElement("style");
    st.dataset.windows = "";
    st.textContent = WINDOW_CSS;
    root.appendChild(st);
  }
  const tabs = w.tabs;
  const keyOf = (k: string | null): string =>
    opts.key ? opts.key(k) : tabs.length ? `window:${name}:${String(k)}` : `window:${name}`;
  const keyed = tabs.map((t) => [t.key, t] as const);
  const start = keyed.find(([k]) => k === text(opts.tab)) ?? keyed[0];
  let cur: string | null = start?.[0] ?? null;
  const body = card.windows.open(or(w.title, name), keyOf(cur));
  // the body is always in the window's box
  const parent: Element | null = body.parentElement;
  const box = parent as HTMLElement;
  box.classList.add("pnx", ...list(opts.cls).map(text));
  const tt = box.querySelector("h3 > span");
  if (w.picture && tt) {
    tt.classList.add("wtt");
    tt.prepend(nodes(html`<span class="wtpic">${pic(w.picture)}</span>`));
  }
  const c = kit(card);
  const host = document.createElement("div");
  host.className = "pn";
  body.appendChild(host);
  // signal: { entity, min, max, lost } - how well it is heard, as five bars in the title bar (a
  // tab's own, else the window's); a tap opens it. Its range (default 0-5): its lowest one bar,
  // its highest five; one bar in yellow; struck through in red when it is not heard at all (lost,
  // a binary sensor, on); greyed while unknown
  const sig = document.createElement("button");
  sig.type = "button";
  sig.className = "wsig";
  sig.hidden = true;
  paint(
    sig,
    html`<svg viewBox="0 0 20 16" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => svg`<rect x=${i * 4.2} y=${(16 - (i + 1) * 3.2).toFixed(1)} width="3" height=${((i + 1) * 3.2).toFixed(1)} rx="1"/>`)}<path class="sl" d="M1.5 15 L18.5 1.5"/></svg>`,
  );
  box.querySelector("h3 .x")?.before(sig);
  let sigQ: Signal | null = null;
  sig.addEventListener("click", () => {
    if (sigQ) card._moreInfo(text(sigQ.entity));
  });
  const rects = [...sig.querySelectorAll("rect")];
  const paintSig = (q: Signal | undefined): void => {
    sigQ = q ?? null;
    sig.hidden = !sigQ?.entity;
    if (!sigQ?.entity) return;
    const v = c.num(sigQ.entity);
    const hi = sigQ.max;
    // heard at all is one bar: the lowest value is weak, not gone
    const n = signalBars(v, sigQ.min, hi);
    rects.forEach((r, i) => r.classList.toggle("on", i < n));
    // unavailable is Home Assistant not hearing the controller, not the device: unknown, not lost
    const lost = c.st(sigQ.lost)?.state === "on";
    if (lost)
      rects.forEach((r) => {
        r.classList.remove("on");
      });
    sig.classList.toggle("lost", lost);
    sig.classList.toggle("low", !lost && Number.isFinite(v) && n <= 1);
    sig.classList.toggle("na", !lost && !Number.isFinite(v));
    const say = lost
      ? t("noSignal")
      : Number.isFinite(v)
        ? t("signalOf", { n: c.nf(v, 0), of: hi })
        : t("signalUnknown");
    sig.title = say;
    sig.setAttribute("aria-label", say);
  };
  // a status line, a hero, the blocks
  const fill = (into: HTMLElement, x: WindowPane, draws: (Draw | null)[]): void => {
    const hero = x.hero;
    // where no rule holds and there is no default, the line says what the hero says
    const says = hero?.type === "floor_heating" ? () => roomsHeating(c, hero) : () => [];
    if (x.status || hero?.type === "floor_heating")
      draws.push(statusLine(c, into, x.status ?? [], says));
    if (hero?.type === "part") {
      const H = partOf(heroes, hero.name);
      if (H) draws.push(wrap(c, into, hero, (el) => H(c, el, hero.options, x)));
      else warn(`windows.${name}: no hero called ${hero.name}`);
    } else if (hero) draws.push(wrap(c, into, hero, (el) => drawHero(c, el, hero)));
    for (const b of x.blocks) draws.push(block(c, into, b, name, x));
  };
  const draws: (Draw | null)[] = [];
  fill(host, w, draws);
  let tdraws: (Draw | null)[] = [];
  let paintTabs = (): void => {
    /* no tabs */
  };
  let openTab: (() => void) | null = null;
  const tabOf = (k: string | null): WindowTab | undefined => tabs.find((x) => x.key === k);
  const draw = (): void => {
    if (!body.isConnected && body.dataset.shown) {
      return;
    }
    body.dataset.shown = "1";
    paintTabs();
    paintSig((tabs.length ? tabOf(cur)?.signal : null) ?? w.signal);
    for (const d of [...draws, ...tdraws]) d?.();
    fillPics(c, box);
  };
  if (start) {
    const bar = document.createElement("div");
    bar.className = "wtabs";
    bar.setAttribute("role", "tablist");
    bar.hidden = tabs.length < 2;
    const pane = document.createElement("div");
    pane.className = "wtabp pn";
    pane.setAttribute("role", "tabpanel");
    host.append(bar, pane);
    const show = (k: string, x: WindowTab): void => {
      cur = k;
      card.windows.setKey(keyOf(k));
      pane.classList.remove("in");
      pane.getBoundingClientRect();
      pane.classList.add("in");
      pane.replaceChildren();
      tdraws = [];
      fill(pane, x, tdraws);
      draw();
    };
    // filled in place, never rebuilt: Home Assistant updates the window many times a second, and
    // a tap whose element is replaced under the finger is lost
    const btns = tabs.map((x) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      const k = x.key;
      b.dataset.k = k;
      add(b, html`<i class="dot none"></i><span></span><small></small>`);
      pick(b, "span").textContent = x.title;
      b.addEventListener("click", () => {
        show(k, x);
      });
      bar.appendChild(b);
      return { x, b, k, dot: pick(b, "i"), val: pick(b, "small") };
    });
    paintTabs = () => {
      for (const { x, b, k, dot, val } of btns) {
        const on = k === cur;
        b.classList.toggle("cur", on);
        b.setAttribute("aria-selected", String(on));
        const badge = x.badge ? partOf(badges, x.badge) : undefined;
        const [d0, v] = badge?.(c, x) ?? ["none", ""];
        // '' a grey dot, 'none' none
        const d = `dot ${d0 ?? "none"}`.trim();
        if (dot.className !== d) dot.className = d;
        c.set(val, v || "");
      }
    };
    openTab = () => {
      show(...start);
    };
  }
  c.onChange(draw);
  card.windows.onRedraw(draw);
  card.windows.onClose(c.done);
  if (openTab) openTab();
  else draw();
}
