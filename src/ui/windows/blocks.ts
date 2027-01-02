/**
 * The blocks a window put together in the YAML is built of: tiles, levels, choices, steppers,
 * switches, lamps, buttons, lists, settings, a history chart and the way to a device's values.
 *
 * @packageDocumentation
 */

import { html, nothing } from "lit";
import { attr } from "../../core/hass.ts";
import { or, list, type Yaml } from "../../core/values.ts";
import type { Block, ControlRow, CustomBlock, Levels } from "../../config/windows.ts";
import { levelOptions, stepValue } from "../../model/windows.ts";
import { add, nodes, paint } from "../lit.ts";
import { answer, press } from "../press.ts";
import { history } from "./history.ts";
import { daily, timeline } from "./days.ts";
import { CHEV, optText, pic, pick, pickButton, text, type Ctx, type Draw } from "./kit.ts";
import { onWidth, wordFitter } from "./words.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

/** The button a click inside an element was on, when it matches the selector. */
function clicked(e: Event, sel: string): HTMLButtonElement | null {
  return e.target instanceof Element ? e.target.closest<HTMLButtonElement>(sel) : null;
}

/** A number's bounds as a stepper keeps to them: none where it has none. */
function bounds(a: Yaml): [number, number] {
  const min = Number(a.min);
  const max = Number(a.max);
  return [finite(min) ? min : -Infinity, finite(max) ? max : Infinity];
}

/** A number's value as a row shows it: its decimals by its step, and its unit. */
function numberText(c: Ctx, v: number, a: Yaml): string {
  const u = text(or(a.unit_of_measurement, ""));
  return finite(v) ? `${c.nf(v, (Number(a.step) || 1) < 1 ? 1 : 0)}${u ? " " + u : ""}` : "–";
}

/**
 * Rising bars, one tap per level: a select's options, a number's steps, or a climate entity's fan
 * modes. Its draw takes whether the air moves at all.
 */
export function levels(c: Ctx, host: HTMLElement, x: Levels): (moving?: boolean) => void {
  const { card, st, set } = c;
  const id = text(x.entity);
  const dom = id.replace(/\..*/s, "");
  const speeds = x.speeds;
  // the choice that means "the speed set by hand" is not a bar but a slider of its own, the
  // number it sets; moving it also makes that choice
  const man = x.manual;
  const name = x.label;
  const opts = (): string[] => levelOptions(dom, st(id)?.attributes ?? {}, man?.option ?? null);
  const now = (): unknown => {
    const s = st(id);
    if (!s) return undefined;
    return dom === "climate"
      ? s.attributes.fan_mode
      : dom.includes("number")
        ? String(+parseFloat(s.state).toFixed(3))
        : s.state;
  };
  const put = (o: string): void => {
    if (dom.includes("select")) card._svc(dom, "select_option", { entity_id: id, option: o });
    else if (dom === "climate")
      card._svc("climate", "set_fan_mode", { entity_id: id, fan_mode: o });
    else card._svc(dom, "set_value", { entity_id: id, value: +o });
  };
  const el = document.createElement("div");
  el.className = "nilfan";
  host.appendChild(el);
  paint(
    el,
    html`<div class="nfh">${pic(or(x.icon, card.icons.of("ventilation")))}<b>${name} <span class="fv"></span></b><small></small></div><div class="bars" role="radiogroup" aria-label=${name}></div>
    ${man ? html`<label class="nfm"><span>${man.label}</span><input type="range" aria-label=${man.label}><b></b></label>` : ""}`,
  );
  el.addEventListener("click", (e) => {
    const b = clicked(e, ".bars button");
    if (!b || b.classList.contains("on") || b.disabled) return;
    put(text(b.dataset.o));
    answer(card, b);
  });
  const rg = el.querySelector<HTMLInputElement>(".nfm input");
  if (rg && man) {
    const mdom = man.entity.replace(/\..*/s, "");
    rg.addEventListener("input", () => {
      const u = c.val(man.entity)[1];
      set(el.querySelector(".nfm b"), u ? `${rg.value} ${u}` : rg.value);
    });
    rg.addEventListener("change", () => {
      card._svc(mdom, "set_value", { entity_id: man.entity, value: +rg.value });
      if (now() !== man.option && dom.includes("select")) put(man.option);
      answer(card, el.querySelector(".nfm"));
    });
  }
  return (moving = true) => {
    const v = String(now());
    const fo = opts();
    const o = fo.length ? fo : st(id) ? [v] : [];
    const key = o.join("|");
    const cur = o.indexOf(v);
    const bars = pick(el, ".bars");
    const lock = c.holds(x.disabled_if, false);
    if (bars.dataset.k !== key) {
      bars.dataset.k = key;
      paint(
        bars,
        html`${o.map((y, i) => html`<button type="button" role="radio" data-o=${y} aria-label="${name} ${y}"><i style="--h:${Math.round(18 + (82 * i) / Math.max(1, o.length - 1))}%"></i><span>${x.names.get(y) ?? optText(c, id, y)}</span></button>`)}`,
      );
    }
    bars.querySelectorAll<HTMLButtonElement>("button").forEach((b, i) => {
      b.classList.toggle("on", i === cur);
      b.classList.toggle("fill", i < cur);
      b.setAttribute("aria-checked", String(i === cur));
      b.disabled = lock || !fo.length || !c.ok(id);
    });
    const isMan = !!man && v === man.option;
    if (rg && man) {
      const s = st(man.entity);
      const a = s?.attributes ?? {};
      const n = parseFloat(String(s?.state));
      pick(el, ".nfm").classList.toggle("on", isMan);
      if (document.activeElement !== rg && c.card.shadowRoot?.activeElement !== rg) {
        rg.min = text(a.min ?? 0);
        rg.max = text(a.max ?? 100);
        rg.step = text(a.step ?? 1);
        if (finite(n)) rg.value = String(n);
        set(el.querySelector(".nfm b"), c.fmt(man.entity));
      }
      rg.disabled = lock || !c.ok(man.entity);
    }
    set(
      el.querySelector(".fv"),
      st(id) ? (man && isMan ? `${man.label} · ${c.fmt(man.entity)}` : optText(c, id, v)) : "–",
    );
    set(
      el.querySelector("small"),
      speeds
        .map((s) =>
          [s.label, c.val(s.entity, s.precision).join(" ").trim()].filter(Boolean).join(" "),
        )
        .join(" · "),
    );
    el.classList.toggle("idle", !moving || cur <= 0);
    el.style.setProperty("--fs", `${String(Math.max(0.5, 3.2 - cur * 0.6))}s`);
  };
}

/**
 * One control row: a select as a row of choices, a number with − and +, a switch; greyed while
 * its `disabled_if:` conditions hold.
 */
function controlRow(c: Ctx, host: HTMLElement, x: ControlRow, dflt?: string): Draw {
  const { card, st, on, ok, set } = c;
  const id = text(x.entity);
  const dom = id.replace(/\..*/s, "");
  const kind = or(
    or(x.as, dflt),
    dom.includes("select") ? "options" : dom.includes("number") ? "stepper" : "switch",
  );
  const o = document.createElement("div");
  host.appendChild(o);
  const lock = (): boolean => c.holds(x.disabled_if, false);
  if (kind === "options") {
    o.className = "lnopt";
    paint(o, html`<span></span><div class="sgx" role="radiogroup"></div>`);
    o.addEventListener("click", (e) => {
      const b = clicked(e, "button");
      if (!b || b.classList.contains("on") || b.disabled) return;
      card._svc(dom, "select_option", { entity_id: id, option: b.dataset.o });
      answer(card, b);
    });
    return () => {
      set(o.querySelector("span"), c.label(x));
      const s = st(id);
      const l = list(attr(s, "options")).map(String);
      const g = pick(o, ".sgx");
      const key = l.join("|");
      const dis = lock() || !ok(id);
      if (g.dataset.k !== key) {
        g.dataset.k = key;
        // many choices (a machine's programs): a grid of names, not one row; a few: equal parts
        // of one row, never wrapped
        g.classList.toggle("many", l.length > 6);
        g.classList.toggle("few", l.length <= 4);
        paint(
          g,
          html`${l.map((v) => html`<button type="button" role="radio" data-o=${v}>${x.options.get(v) ?? optText(c, id, v)}</button>`)}`,
        );
      }
      // the choices that mean nothing is on: shown chosen, but not lit
      const quiet = x.quiet;
      for (const b of g.querySelectorAll<HTMLButtonElement>("button")) {
        const sel = b.dataset.o === s?.state;
        b.classList.toggle("on", sel);
        b.classList.toggle("quiet", quiet.includes(text(b.dataset.o)));
        b.setAttribute("aria-checked", String(sel));
        b.disabled = dis;
      }
    };
  }
  if (kind === "stepper") {
    o.className = "lnopt row";
    paint(
      o,
      html`<span></span><div class="stp"><button type="button" class="c7st" data-d="-1" aria-label="${t("less")}">−</button><b></b><button type="button" class="c7st" data-d="1" aria-label="${t("more")}">+</button></div>`,
    );
    o.addEventListener("click", (e) => {
      const b = clicked(e, ".c7st");
      if (!b || b.disabled) return;
      const s = st(id);
      const a = s?.attributes ?? {};
      const v = parseFloat(String(s?.state));
      if (!finite(v)) return;
      card._svc(dom, "set_value", {
        entity_id: id,
        value: stepValue(v, Number(a.step) || 1, Number(b.dataset.d), ...bounds(a)),
      });
      answer(card, b);
    });
    const minus = pickButton(o, '[data-d="-1"]');
    const plus = pickButton(o, '[data-d="1"]');
    return () => {
      set(o.querySelector("span"), c.label(x));
      const s = st(id);
      const a = s?.attributes ?? {};
      const v = parseFloat(String(s?.state));
      const dis = lock();
      set(o.querySelector("b"), numberText(c, v, a));
      minus.disabled = dis || !(v > Number(a.min));
      plus.disabled = dis || !(v < Number(a.max));
    };
  }
  o.className = "lnopt row c7sw";
  o.setAttribute("role", "switch");
  paint(o, html`<span><em></em><small class="sn"></small></span><i class="tg"></i>`);
  o.addEventListener("click", () => {
    if (o.classList.contains("dis")) return;
    card._svc("homeassistant", on(id) ? "turn_off" : "turn_on", { entity_id: id });
    answer(card, o);
  });
  return () => {
    set(o.querySelector("em"), c.label(x));
    set(o.querySelector(".sn"), card.markers.since(st(id)));
    o.classList.toggle("on", on(id));
    o.setAttribute("aria-checked", String(on(id)));
    o.classList.toggle("dis", lock() || !ok(id));
  };
}

/**
 * One line of words that doesn't fit its box: smaller until it does, never below 12 px - a number
 * cut short reads as another number.
 */
function fitLine(e: HTMLElement): void {
  e.style.fontSize = "";
  if (!e.clientWidth) return;
  for (let i = 0; i < 2 && e.scrollWidth > e.clientWidth + 1; i++)
    e.style.fontSize = `${String(Math.max(12, Math.floor((parseFloat(getComputedStyle(e).fontSize) * e.clientWidth) / e.scrollWidth)))}px`;
}

/** Runs every draw. */
const all =
  (ds: readonly Draw[]): Draw =>
  () => {
    ds.forEach((d) => {
      d();
    });
  };

/** A wrapper of a block's own, appended to its element. */
function box(el: HTMLElement, cls: string, tag = "div"): HTMLElement {
  const w = document.createElement(tag);
  w.className = cls;
  el.appendChild(w);
  return w;
}

/** A block the card builds itself. */
type OwnBlock = Exclude<Block, CustomBlock>;

/** What builds each block the card builds itself, by its type. */
type Builders = {
  readonly [K in OwnBlock["type"]]: (
    c: Ctx,
    el: HTMLElement,
    b: Extract<OwnBlock, { readonly type: K }>,
  ) => Draw | null | undefined;
};

/** The blocks a window can be built of, by the name the YAML gives them. */
const BLOCKS: Builders = {
  // icon, number and label; secondary: a second value under it (a timestamp as "29 h ago");
  // warn_if: yellow
  tiles(c, el, b) {
    const g = box(el, "c9stats");
    const ts = b.items.map((x) => {
      const t = document.createElement("button");
      t.type = "button";
      t.className = "c9s";
      paint(
        t,
        html`${pic(x.icon)}<b></b><small></small>${x.secondary ? html`<small class="sec"></small>` : nothing}`,
      );
      g.appendChild(t);
      t.addEventListener("click", () => {
        c.card._moreInfo(x.entity);
      });
      return { x, t, b: pick(t, "b"), k: { v: "" } };
    });
    // a number is made smaller, never cut
    new ResizeObserver(() => {
      ts.forEach(({ b: n }) => {
        fitLine(n);
      });
    }).observe(g);
    return () => {
      for (const { x, t, b: n, k } of ts) {
        const [v, u] = c.val(x.entity, x.precision);
        const key = `${v}\u0000${u}`;
        if (k.v !== key) {
          k.v = key;
          paint(n, html`${v}${u ? html`<span>${u}</span>` : nothing}`);
          fitLine(n);
        }
        t.classList.toggle("att", c.holds(x.warn_if, false));
        c.set(t.querySelector("small"), c.label(x));
        if (x.secondary)
          c.set(
            t.querySelector(".sec"),
            [x.secondary_label, c.show(x.secondary)].filter(Boolean).join(" "),
          );
      }
    };
  },
  levels(c, el, b) {
    const d = levels(c, box(el, "wlvl"), b);
    return () => {
      d(!c.holds(b.stopped_if, false));
    };
  },
  options: (c, el, b) => controlRow(c, box(el, "wgrp"), b, "options"),
  stepper: (c, el, b) => controlRow(c, box(el, "wgrp"), b, "stepper"),
  // a room's lamps as big tiles: a tap switches one, a hold opens Home Assistant's dialog; All off
  // while one is on; and the way into the room (room: its id)
  lamps(c, el, b) {
    const { card, st, on, ok } = c;
    const its = b.items;
    const room = card.rooms.list?.find((r) => r.id === b.room);
    const bar = box(el, "lmpbar");
    const off = document.createElement("button");
    off.type = "button";
    off.className = "lmpall";
    off.textContent = t("allOff");
    bar.appendChild(off);
    off.addEventListener("click", () => {
      const ids = its.map((x) => x.entity).filter(on);
      if (!ids.length) return;
      card._svc("homeassistant", "turn_off", { entity_id: ids });
      answer(card, off);
    });
    if (room) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "lmpgo";
      go.textContent = t("openRoom", { room: card.rooms.name(room) });
      bar.appendChild(go);
      go.addEventListener("click", () => {
        card.windows.close();
        card.rooms.openSoon(room);
      });
    }
    const g = box(el, "lmps");
    const ts = its.map((x) => {
      const id = x.entity;
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "lmp";
      tile.dataset.entity = id;
      paint(tile, html`<span class="lmpi"></span><b></b><small></small>`);
      g.appendChild(tile);
      // the icon the plan shows: the YAML's, else the lamp's own in Home Assistant
      const si = card.icons.item(pick(tile, ".lmpi"), x.icon, "ceiling");
      press(
        card,
        tile,
        () => {
          if (!ok(id)) return;
          card._svc("homeassistant", on(id) ? "turn_off" : "turn_on", { entity_id: id });
          answer(card, tile);
        },
        () => {
          card._moreInfo(id);
        },
      );
      return { x, id, tile, si };
    });
    return () => {
      for (const { x, id, tile, si } of ts) {
        const s = st(id);
        const lit = on(id);
        const br = attr(s, "brightness");
        if (si && si.stateObj !== s) {
          si.hass = card._hass;
          si.stateObj = s;
        }
        c.set(tile.querySelector("b"), c.label(x));
        c.set(
          tile.querySelector("small"),
          !ok(id)
            ? t("unavailable")
            : lit
              ? br != null
                ? t("onBrightness", { p: Math.round(Number(br) / 2.55) })
                : t("on")
              : t("off"),
        );
        tile.classList.toggle("on", lit);
        tile.classList.toggle("dis", !ok(id));
        tile.setAttribute("aria-pressed", String(lit));
      }
      off.disabled = !its.some((x) => on(x.entity));
    };
  },
  switches(c, el, b) {
    const w = box(el, b.two ? "wgrp two" : "wgrp");
    return all(
      b.items.map((x) => {
        const draw = controlRow(c, w, x, "switch");
        if (x.icon) w.lastElementChild?.prepend(nodes(pic(x.icon, "wsi")));
        return draw;
      }),
    );
  },
  // a group of controls under one heading (a washer's program): each row as its entity suits, or
  // as: options | stepper | switch
  group(c, el, b) {
    const w = box(el, "wgrp");
    if (b.title) add(w, html`<div class="wbh">${text(b.title)}</div>`);
    return all(b.items.map((x) => controlRow(c, w, x)));
  },
  // big buttons: a switch on or off, a button pressed, a script run; protect: true needs a hold,
  // for what can't be undone
  buttons(c, el, b) {
    const { card, on, set } = c;
    const w = box(el, "wbtns");
    const bs = b.items.map((x) => {
      const id = x.entity;
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "qs" + (x.protect ? " hold" : "");
      paint(
        tile,
        html`${pic(or(x.icon, card.icons.of("button")))}<span><b></b>${x.protect ? html`<small>${t("hold")}</small>` : nothing}</span>`,
      );
      w.appendChild(tile);
      const dom = id.replace(/\..*/s, "");
      const go = (): void => {
        if (dom.includes("button")) card._svc(dom, "press", { entity_id: id });
        else if (dom === "script" || dom === "scene") card._svc(dom, "turn_on", { entity_id: id });
        else card._svc("homeassistant", on(id) ? "turn_off" : "turn_on", { entity_id: id });
        answer(card, tile);
      };
      if (x.protect)
        press(
          card,
          tile,
          () => {
            answer(card, tile);
          },
          go,
        );
      else tile.addEventListener("click", go);
      return { x, id, t: tile };
    });
    return () => {
      for (const { x, id, t } of bs) {
        set(t.querySelector("b"), c.label(x));
        t.classList.toggle("on", on(id));
        t.disabled =
          c.holds(x.disabled_if, false) || c.st(id)?.state === "unavailable" || !c.st(id);
      }
    };
  },
  // rows: a name and its value; a tap opens it
  list(c, el, b) {
    const w = box(el, "c3list wlist");
    const rs = b.items.map((x) => {
      const r = document.createElement("button");
      r.type = "button";
      r.className = "cr";
      paint(
        r,
        html`${pic(x.icon, "cri")}<span class="crl"></span><span class="crv"></span>${CHEV}`,
      );
      w.appendChild(r);
      r.addEventListener("click", () => {
        c.card._moreInfo(x.entity);
      });
      return { x, r, said: "" };
    });
    const fit = wordFitter(c, w, ".crl", "", false);
    onWidth(w, fit);
    return () => {
      for (const o of rs) {
        const label = c.label(o.x);
        // a label broken into lines has marks in it, and is not its text any more
        if (o.said !== label) c.set(o.r.querySelector(".crl"), (o.said = label));
        c.set(o.r.querySelector(".crv"), c.show(o.x.entity));
      }
      fit();
    };
  },
  // folded away: numbers with − and +, switches, choices, commands only with a hold, values
  settings(c, el, b) {
    const { card, st, on, ok, set } = c;
    const det = box(el, "c9adv pnset", "details");
    paint(
      det,
      html`<summary class="cr">${pic(or(b.icon, c.card.icons.of("settings")), "cri")}<span class="crl">${b.title}</span><span class="crv"></span>${CHEV}</summary><div class="c9advb"><div class="c3list"></div></div>`,
    );
    const list0 = pick(det, ".c3list");
    const rows = b.items.map((x) => {
      const id = x.entity;
      const dom = id.replace(/\..*/s, "");
      const isNum = dom.includes("number");
      const isSw = /switch|input_boolean/.test(dom);
      const isBtn = dom.includes("button");
      const r = document.createElement(isNum ? "div" : "button");
      if (r instanceof HTMLButtonElement) r.type = "button";
      r.className = "cr" + (isSw ? " c7sw" : isBtn ? " tap hold" : " tap");
      paint(
        r,
        html`<span class="crl"><em></em><small class="sn"></small></span>${isNum ? html`<button type="button" class="c7st" data-d="-1" aria-label="${t("less")}">−</button><b></b><button type="button" class="c7st" data-d="1" aria-label="${t("more")}">+</button>` : isSw ? html`<i class="tg"></i>` : html`<span class="crv"></span>`}`,
      );
      list0.appendChild(r);
      if (isNum)
        r.addEventListener("click", (e) => {
          const bt = clicked(e, ".c7st");
          if (!bt) return;
          const s = st(id);
          const a = s?.attributes ?? {};
          const v = parseFloat(String(s?.state));
          if (!finite(v)) return;
          card._svc(dom, "set_value", {
            entity_id: id,
            value: stepValue(v, Number(a.step) || 1, Number(bt.dataset.d), ...bounds(a)),
          });
          answer(card, bt);
        });
      else if (isSw)
        r.addEventListener("click", () => {
          if (!ok(id)) return;
          card._svc("homeassistant", on(id) ? "turn_off" : "turn_on", { entity_id: id });
          answer(card, r);
        });
      else if (isBtn)
        press(
          card,
          r,
          () => {
            card._moreInfo(id);
          },
          () => {
            // Home Assistant cannot reach it: nothing to run
            if (st(id)?.state === "unavailable") return;
            card._svc(dom, "press", { entity_id: id });
            answer(card, r);
          },
        );
      else
        r.addEventListener("click", () => {
          card._moreInfo(id);
        });
      return { x, id, dom, isNum, isSw, isBtn, r };
    });
    return () => {
      for (const { x, id, dom, isNum, isSw, isBtn, r } of rows) {
        set(r.querySelector(".crl em"), c.label(x));
        // a command never pressed is unknown, and can be
        r.classList.toggle("na", isBtn ? st(id)?.state === "unavailable" : !ok(id));
        // a state: since when
        const s0 = st(id);
        const word =
          !!s0 &&
          !/number|button/.test(dom) &&
          !finite(parseFloat(s0.state)) &&
          s0.attributes.device_class !== "timestamp" &&
          !finite(Date.parse(s0.state));
        set(r.querySelector(".sn"), word ? card.markers.since(s0) : "");
        if (isNum) {
          const a = s0?.attributes ?? {};
          const v = parseFloat(String(s0?.state));
          const [min, max] = [Number(a.min), Number(a.max)];
          set(r.querySelector("b"), numberText(c, v, a));
          pickButton(r, '[data-d="-1"]').disabled = !(v > min) && finite(min);
          pickButton(r, '[data-d="1"]').disabled = !(v < max) && finite(max);
        } else if (isSw) {
          r.classList.toggle("on", on(id));
          r.setAttribute("role", "switch");
          r.setAttribute("aria-checked", String(on(id)));
        } else
          set(
            r.querySelector(".crv"),
            isBtn ? (st(id)?.state === "unavailable" ? t("unavailable") : t("hold")) : c.show(id),
          );
      }
    };
  },
  history,
  timeline,
  daily,
  // the device's own list of values (as Home Assistant's device page), opened from a row
  device(c, el, b) {
    if (!b.entity) return null;
    const w = document.createElement("div");
    w.className = "c3list";
    paint(
      w,
      html`<button type="button" class="cr"><ha-icon class="cri" icon=${c.card.icons.of("all_values")}></ha-icon><span class="crl">${b.label}</span><span class="crv"></span>${CHEV}</button>`,
    );
    el.appendChild(w);
    pick(w, "button").addEventListener("click", () => {
      c.card.windows.drill();
      c.card.device.open(text(b.entity), { readOnly: b.read_only });
    });
    return null;
  },
};

/** Builds a block the card builds itself in its element, and returns what draws it on every update. */
export function drawBlock(c: Ctx, el: HTMLElement, b: OwnBlock): Draw | null | undefined {
  switch (b.type) {
    case "tiles":
      return BLOCKS.tiles(c, el, b);
    case "levels":
      return BLOCKS.levels(c, el, b);
    case "options":
      return BLOCKS.options(c, el, b);
    case "stepper":
      return BLOCKS.stepper(c, el, b);
    case "lamps":
      return BLOCKS.lamps(c, el, b);
    case "switches":
      return BLOCKS.switches(c, el, b);
    case "group":
      return BLOCKS.group(c, el, b);
    case "buttons":
      return BLOCKS.buttons(c, el, b);
    case "list":
      return BLOCKS.list(c, el, b);
    case "settings":
      return BLOCKS.settings(c, el, b);
    case "history":
      return BLOCKS.history(c, el, b);
    case "timeline":
      return BLOCKS.timeline(c, el, b);
    case "daily":
      return BLOCKS.daily(c, el, b);
    case "device":
      return BLOCKS.device(c, el, b);
  }
}
