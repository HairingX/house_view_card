/**
 * The pictures at the top of a window put together in the YAML: the air through a ventilation
 * unit, a tank's fill level, a machine's program, a motion sensor, a room's climate on a dial, and
 * the rooms of a heating system.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { attr } from "../../core/hass.ts";
import { either, isYaml, list, yaml, type Yaml } from "../../core/values.ts";
import {
  band,
  bothWays,
  co2Level,
  dewPoint,
  dialArc,
  dialPoint,
  DIAL,
  humidityLevel,
  machineTimeLeft,
  minutesPer,
  modeClock,
  presenceDuration,
  stepValue,
  tempColor,
} from "../../model/windows.ts";
import { paint } from "../lit.ts";
import { levels } from "./blocks.ts";
import { ent, isEnt, optText, pic, pick, text, type Ctx, type Draw, type Part } from "./kit.ts";

const finite = Number.isFinite;

let canvas: CanvasRenderingContext2D | null | undefined;

/** A canvas to measure text with, the same one every time; null where there is none. */
function measurer(): CanvasRenderingContext2D | null {
  canvas ??= document.createElement("canvas").getContext("2d");
  return canvas;
}

const entities = (v: unknown): Yaml[] =>
  list(v)
    .map(ent)
    .filter((x): x is Yaml => x !== null);

/** A list as strings, for comparing a state with. */
const strs = (v: unknown): string[] => list(v).map(String);

/** Whether a state is one of a list; none never is. */
const among = (l: readonly string[], s: string | undefined): boolean =>
  s !== undefined && l.includes(s);

// ---------- ventilation ----------

const FY = 117;

function airflow(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, num, nf, set } = c;
  const ic = card._ic.bind(card);
  const wall = x.layout === "wall";
  const id: Readonly<Record<string, unknown>> = {
    out: x.outside,
    sup: x.supply,
    ext: x.extract,
    exh: x.exhaust,
    eff: x.efficiency ?? x.value,
    in: x.inside,
  };
  const effLabel = (): string => {
    const l = x.efficiency_label ?? x.value_label;
    return l && isEnt(l) && c.st(l) ? c.fmt(l) : text(either(l, wall ? "" : "heat kept"));
  };
  const speeds = entities(x.speeds);
  const fans = entities(x.fans).slice(0, 2);
  const fl = document.createElement("div");
  fl.className = "nilflow";
  el.appendChild(fl);
  // the house drawn around the unit and the rooms: the wall between outside and in
  const house = x.house !== false;
  const wallSvg = (): TemplateResult => svg`<path class="house" d="M124 222 V14 L260 -36 L396 14 V222 Z"/>
      ${fans.map((f, i) => {
        const fx = i ? 396 : 124;
        const o = i ? 1 : -1;
        const xo = fx + o * 54;
        const xi = fx - o * 50;
        // one arrow through each fan: in, out, or with a head at each end when it turns about
        return svg`<g class="wf" data-f=${i}><path class="air win" d=${band(xo, xi, FY)}/><path class="run win" d="M${xo} ${FY} H${xi + o * 22}"/>
          <path class="air wout" d=${band(xi, xo, FY)}/><path class="run wout" d="M${xi} ${FY} H${xo - o * 22}"/><path class="air wbi" d=${bothWays(xo, xi, FY)}/>
          <g class="tp" data-k="fan${i}" role="button"><rect x=${fx - 50} y="40" width="100" height="34"/><text class="wdir" x=${fx} y="60" text-anchor="middle">${text(either(f.name, ""))}</text></g>
          <text class="l wrpm" x=${fx} y="184" text-anchor="middle"></text></g>`;
      })}`;
  // the icon and the readings over the unit are HTML laid over the drawing, not in it: Safari on
  // an iPhone draws an icon in an SVG foreignObject in the wrong place. They keep the drawing's
  // units, scaled with it (--k)
  const VB: readonly [number, number, number, number] = wall
    ? [44, -44, 432, 272]
    : house
      ? [0, -44, 520, 272]
      : [0, 12, 520, 210];
  const over = (
    cls: string,
    x0: number,
    y0: number,
    w: number,
    h: number,
    inner: TemplateResult,
  ): TemplateResult =>
    html`<div class=${cls} style="left:${((x0 - VB[0]) / VB[2]) * 100}%;top:${((y0 - VB[1]) / VB[3]) * 100}%;width:${w}px;height:${h}px">${inner}</div>`;
  paint(
    fl,
    html`<div class="nilsv"><svg viewBox=${VB.join(" ")} role="img" aria-label="Air through the unit">
      ${wall ? wallSvg() : house ? svg`<path class="house" d="M172 222 V14 L344 -36 L508 14 V222 Z"/>` : ""}
      <defs><linearGradient id="nilIn" gradientUnits="userSpaceOnUse" x1="40" x2="480" y1="0" y2="0"><stop class="ga" offset="0"/><stop class="ga" offset=".38"/><stop class="gb" offset=".62"/><stop class="gb" offset="1"/></linearGradient>
        <linearGradient id="nilOut" gradientUnits="userSpaceOnUse" x1="480" x2="40" y1="0" y2="0"><stop class="gc" offset="0"/><stop class="gc" offset=".38"/><stop class="gd" offset=".62"/><stop class="gd" offset="1"/></linearGradient>
        <linearGradient id="nilByp" gradientUnits="userSpaceOnUse" x1="192" x2="328" y1="0" y2="0"><stop class="ga" offset="0"/><stop class="gb" offset="1"/></linearGradient></defs>
      ${
        wall
          ? ""
          : svg`<path class="air" d="M40 78 H466 V73 L486 84 L466 95 V90 H40 A6 6 0 0 1 40 78 Z" fill="url(#nilIn)" stroke="url(#nilIn)"/><path class="run" d="M40 84 H462"/>
      <path class="air" d="M480 144 H54 V139 L34 150 L54 161 V156 H480 A6 6 0 0 0 480 144 Z" fill="url(#nilOut)" stroke="url(#nilOut)"/><path class="run" d="M480 150 H58"/>`
      }
      <g class="ux" data-k="eff" role="button" aria-label=${wall ? "the unit" : text(either(x.efficiency_label, "heat kept"))}><rect class="unit" x="192" y="26" width="136" height="184" rx="24"/>
      <path class="ring" pathLength="100" d="M260 26 H304 A24 24 0 0 1 328 50 V186 A24 24 0 0 1 304 210 H216 A24 24 0 0 1 192 186 V50 A24 24 0 0 1 216 26 Z"/>
      <g class="utx"><text class="eff" data-r=".eff" x="260" y="120" text-anchor="middle"></text><text class="effl" data-r=".effl" x="260" y="144" text-anchor="middle"></text>
      </g>
      <path class="thru" d="M192 84 H328" stroke="url(#nilByp)"/><path class="thru run" d="M192 84 H328"/></g>
      ${
        wall
          ? ""
          : svg`<g class="tp" data-k="out" role="button"><rect x="30" y="14" width="130" height="56"/><text class="l" x="40" y="34">Outside</text><text class="t tout" x="40" y="60"></text></g>
      <g class="tp" data-k="sup" role="button"><rect x="360" y="14" width="130" height="56"/><text class="l" x="480" y="34" text-anchor="end">To the rooms</text><text class="t tsup" x="480" y="60" text-anchor="end"></text></g>
      <g class="tp" data-k="ext" role="button"><rect x="360" y="166" width="130" height="52"/><text class="l" x="480" y="183" text-anchor="end">From the rooms</text><text class="t text" x="480" y="209" text-anchor="end"></text></g>
      <g class="tp" data-k="exh" role="button"><rect x="30" y="166" width="130" height="52"/><text class="l" x="40" y="183">Out</text><text class="t texh" x="40" y="209"></text></g>`
      }
    </svg>${over("mic", 236, 32, 48, 42, html`<ha-icon></ha-icon>`)}${over("uinfo", 198, 142, 124, 64, html`<div class="urows"></div>`)}</div>`,
  );
  if (wall) fl.classList.add("wall");
  const sv = pick(fl, ".nilsv");
  new ResizeObserver(() => {
    sv.style.setProperty("--k", String(sv.clientWidth / VB[2]));
  }).observe(sv);
  const modes = entities(x.modes);
  const readings = entities(x.readings);
  let mode: Yaml | null = null;
  for (const g of fl.querySelectorAll<SVGElement>("[data-k]"))
    g.addEventListener("click", () => {
      const k0 = g.dataset.k ?? "";
      const f = /^fan(\d)$/.exec(k0);
      const k = f
        ? either(either(fans[Number(f[1])]?.rpm, x.direction), x.fan)
        : k0 === "eff" && mode
          ? mode.entity
          : either(id[k0], k0 === "eff" ? either(x.direction, x.fan) : null);
      if (k) card._moreInfo(text(k));
    });
  // which way the fans blow, by the mode's state: in, out, through (in at one and out at the
  // other) or alternate (each turns about); a state may also have its own icon over the unit
  const DIRS = new Map(
    Object.entries(yaml(x.directions)).map(([k, v]): [string, Yaml] => [
      k,
      typeof v === "string" ? { flow: v } : yaml(v),
    ]),
  );
  const dirOf = (): Yaml | null => {
    const s = x.direction ? c.st(x.direction)?.state : null;
    return DIRS.get(String(s)) ?? null;
  };
  const lv = x.level
    ? levels(c, fl, {
        entity: x.level,
        label: x.level_label,
        speeds: wall ? [] : speeds,
        manual: x.level_manual,
      })
    : null;
  const drawWall = (): void => {
    const how0 = text(either(either(dirOf()?.flow, x.default_direction), "through"));
    const how = how0 === "opposite" ? "through" : how0;
    const alt = how === "alternate";
    const cin = finite(num(id.out)) ? tempColor(num(id.out), x.temp_colors) : "#9aa5b3";
    const cout = finite(num(id.in)) ? tempColor(num(id.in), x.temp_colors) : "#9aa5b3";
    fans.forEach((f, i) => {
      const g = pick<SVGGElement>(fl, `.wf[data-f="${String(i)}"]`);
      // through the house: in at the first, out at the second
      const lit = alt || how === "both" ? "bi" : how === "through" ? (i ? "out" : "in") : how;
      g.classList.toggle("in", lit === "in");
      g.classList.toggle("out", lit === "out");
      g.classList.toggle("bi", lit === "bi");
      for (const [sel, col] of [
        [".air.win", cin],
        [".air.wout", cout],
        [".wbi", cin],
      ] as const) {
        const p = pick<SVGPathElement>(g, sel);
        p.setAttribute("fill", col);
        p.setAttribute("stroke", col);
      }
      set(g.querySelector(".wrpm"), f.rpm && c.ok(f.rpm) ? c.fmt(f.rpm) : "");
    });
  };
  const T = (k: string): SVGTextElement => pick<SVGTextElement>(fl, `[data-r="${k}"]`);
  const put = (k: string, words: unknown, y: number): void => {
    const t = T(k);
    set(t, words);
    t.setAttribute("y", String(y));
    t.style.fontSize = "";
  };
  return () => {
    const t = (k: string): string =>
      finite(num(id[k])) ? `${nf(num(id[k]), 1)}°` : "–";
    // each end of each stream in the colour of its own temperature: the picture says what the air
    // really is - cold air into the house while it defrosts, warm air in on a summer day
    if (!wall) {
      for (const [cls, k] of [
        ["ga", "out"],
        ["gb", "sup"],
        ["gc", "ext"],
        ["gd", "exh"],
      ] as const) {
        const col = tempColor(num(id[k]), x.temp_colors);
        for (const e of fl.querySelectorAll("." + cls)) e.setAttribute("stop-color", col);
      }
      set(fl.querySelector(".tout"), t("out"));
      set(fl.querySelector(".tsup"), t("sup"));
      set(fl.querySelector(".text"), t("ext"));
      set(fl.querySelector(".texh"), t("exh"));
    }
    // a mode that makes the efficiency meaningless (defrosting, bypass) takes its place; it holds
    // while its entity has its state (default on), or is above or below a number
    const isOn = (m: Yaml): boolean =>
      m.above != null || m.below != null
        ? c.holds(
            { condition: "numeric_state", entity_id: m.entity, above: m.above, below: m.below },
            false,
          )
        : c.holds({ entity: m.entity, state: m.state ?? "on" }, false);
    mode = modes.find((m) => isOn(m) && c.holds(m.conditions, true)) ?? null;
    fl.classList.toggle("mode", !!mode);
    fl.classList.toggle("bypass", !!mode?.bypass);
    if (mode) fl.classList.remove("named");
    const mi = pick(fl, ".mic ha-icon");
    const ico = text(
      mode
        ? either(mode.icon, ic("mode"))
        : x.icon === false
          ? ""
          : either(
              either(wall && dirOf()?.icon, x.icon),
              wall ? ic("ventilation") : id.eff ? ic("heat_recovery") : "",
            ),
    );
    fl.classList.toggle("hasic", !!ico);
    if (mi.getAttribute("icon") !== ico) mi.setAttribute("icon", ico);
    const v = (e: unknown, p: unknown): string => c.val(e, p).join(" ").trim();
    const lim = (l: unknown, p: unknown, u: string): string => {
      if (l == null) return "";
      if (!(typeof l === "string" && c.st(l))) return text(l);
      const [n, lu] = c.val(l, p);
      return lu && lu !== u ? `${n} ${lu}` : n;
    };
    const rows: [string, string, string][] = [];
    if (mode) {
      const md = mode;
      // how long: a counter in minutes or a timestamp (since:), else since the mode's entity
      // turned on; an entity that only turns on and off counts from its last change
      const sv0 = md.since ? c.st(md.since) : undefined;
      const sn = parseFloat(String(sv0?.state));
      const since =
        sv0 && !finite(sn)
          ? finite(Date.parse(sv0.state))
            ? Date.parse(sv0.state)
            : Date.parse(sv0.last_changed)
          : Date.parse(String(c.st(md.entity)?.last_changed));
      const m =
        sv0 && finite(sn)
          ? Math.round(sn * minutesPer(sv0.attributes.unit_of_measurement))
          : finite(since)
            ? Math.max(0, Math.round((Date.now() - since) / 60000))
            : NaN;
      // how long is left: remaining: (minutes, or the time it ends), or duration: (minutes in
      // all) minus what has run
      const mins = (e: unknown): number => {
        const s = c.st(e);
        if (!s) return finite(Number(e)) ? Number(e) : NaN;
        const n = parseFloat(s.state);
        if (!finite(n) || /T|:/.test(s.state)) {
          const at = Date.parse(s.state);
          return finite(at) ? (at - Date.now()) / 60000 : NaN;
        }
        return n * minutesPer(s.attributes.unit_of_measurement);
      };
      // with after_limit: true the time runs from when the value is back on the right side of
      // its limit; until then it says so
      const less = md.compare === "<";
      const overLimit = (): boolean => {
        const a = parseFloat(String(c.st(md.value)?.state));
        const b =
          typeof md.limit === "string" && c.st(md.limit)
            ? parseFloat(String(c.st(md.limit)?.state))
            : Number(md.limit);
        return less ? a < b : a > b;
      };
      const over = !!md.value && md.limit != null && overLimit();
      const waits = !!md.after_limit && over;
      // the value against its limit, with the sign as it really stands now
      if (md.value) {
        const sign = md.limit == null ? "" : over ? text(either(md.compare, ">")) : less ? ">" : "<";
        rows.unshift([
          text(either(md.value_icon, ic("value"))),
          v(md.value, md.precision),
          md.limit != null
            ? `${sign} ${lim(md.limit, md.precision, c.val(md.value, md.precision)[1])}`
            : "",
        ]);
      }
      // duration: how long it runs; max: the longest it may
      const isMax = md.duration == null && md.max != null;
      const total = md.duration != null ? mins(md.duration) : isMax ? mins(md.max) : NaN;
      const left = waits
        ? NaN
        : md.remaining
          ? mins(md.remaining)
          : finite(total) && finite(m)
            ? total - m
            : NaN;
      // the amber outline is the time still to go: whole while it waits, its head going round
      // clockwise to the top as it runs out
      const clock = modeClock({ ran: m, total, isMax, left, waits, remaining: !!md.remaining });
      const ring = pick<SVGPathElement>(fl, ".ring");
      const togo = clock.togo;
      fl.classList.toggle("ringed", togo != null && togo > 0.005);
      if (togo != null) {
        ring.setAttribute("stroke-dasharray", `${(togo * 100).toFixed(1)} 100`);
        ring.setAttribute("stroke-dashoffset", ((togo - 1) * 100).toFixed(1));
      }
      if (clock.row) rows.push([ic(clock.row[0]), clock.row[1], clock.row[2]]);
      // the heat is still kept: the number stays where it always is, the mode's name over it
      const keep = !!id.eff && !md.bypass;
      fl.classList.toggle("keep", keep);
      const name = either(md.label, c.label(md));
      if (keep) {
        put(".effl", name, 94);
        put(".eff", v(id.eff, x.efficiency_precision ?? x.value_precision), 128);
      } else {
        put(".eff", name, 128);
        put(".effl", either(md.detail, ""), 94);
      }
      // a long word fits in the unit
      const tl = T(keep ? ".effl" : ".eff");
      const w = "getComputedTextLength" in tl ? tl.getComputedTextLength() : 0;
      if (w > 126)
        tl.style.fontSize = `${String(Math.max(8, (parseFloat(getComputedStyle(tl).fontSize) * 126) / w))}px`;
    } else {
      fl.classList.remove("keep");
      for (const r of readings.slice(0, 2))
        rows.push([
          text(either(r.icon, ic("reading"))),
          v(r.entity, r.precision),
          text(either(r.label, "")),
        ]);
      // no number: its state's name is the big line (Heat recovery)
      const named = wall && !id.eff;
      fl.classList.toggle("named", named);
      if (named) {
        put(".eff", effLabel(), 128);
        put(".effl", "", 94);
        const tl = T(".eff");
        tl.style.fontSize = "";
        // measured with the font itself, as the drawing may not be laid out yet (a window still
        // opening)
        const cs = getComputedStyle(tl);
        const cx = measurer();
        const px = parseFloat(cs.fontSize) || 21;
        if (cx) {
          cx.font = `${cs.fontWeight || "600"} ${String(px)}px ${cs.fontFamily || "sans-serif"}`;
          const w = cx.measureText(tl.textContent).width;
          if (w > 124) tl.style.fontSize = `${String(Math.max(8, (px * 124) / w))}px`;
        }
      } else {
        put(".effl", id.eff ? effLabel() : "", 94);
        put(".eff", id.eff ? v(id.eff, x.efficiency_precision ?? x.value_precision) : "", 128);
      }
    }
    const ur = pick(fl, ".urows");
    const key = JSON.stringify(rows);
    if (ur.dataset.k !== key) {
      ur.dataset.k = key;
      ur.style.fontSize = "";
      paint(
        ur,
        html`${rows.map(([i, a, b]) => html`<div class="ur"><ha-icon icon=${i}></ha-icon><b>${a}</b>${b ? html`<span>${b}</span>` : nothing}</div>`)}`,
      );
      // each row fits the unit: smaller, down to 10 px; still too long, its grey part goes on a
      // line of its own; and the rows together smaller still if they are too tall
      const W = 122;
      const shrink = (r: HTMLElement): void => {
        for (let f = 13, k = 0; k < 6 && r.scrollWidth > W && f > 10; k++) {
          f = Math.max(10, (f * W) / r.scrollWidth - 0.2);
          r.style.fontSize = `${String(f)}px`;
        }
      };
      for (const r of ur.querySelectorAll<HTMLElement>(".ur")) {
        shrink(r);
        if (r.scrollWidth > W && r.querySelector("span")) {
          r.classList.add("two");
          r.style.fontSize = "";
          shrink(r);
        }
      }
      for (let f = 13, k = 0; k < 4 && ur.scrollHeight > ur.clientHeight + 0.5; k++) {
        f -= 1;
        ur.style.fontSize = `${String(f)}px`;
      }
    }
    const sp = Math.max(0, ...speeds.map((s) => num(s.entity)).filter(finite));
    const moving = !c.holds(x.stopped_if, false) && (speeds.length ? sp > 0 : true);
    fl.classList.toggle("off", !moving);
    fl.style.setProperty("--sp", `${String(Math.max(0.8, Math.min(6, 120 / (sp || 20))))}s`);
    if (wall) {
      fl.style.setProperty("--fs", `${String(Math.max(0.4, Math.min(3, 1200 / (sp || 600))))}s`);
      drawWall();
    }
    lv?.(moving);
  };
}

// ---------- a fill level ----------

function tank(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, num, nf, set } = c;
  const low = finite(Number(x.low)) ? Number(x.low) : 20;
  paint(
    el,
    html`<div class="bwtx wtank"><div class="bwtank" role="img"><i></i><span></span></div><div class="bwsalt"><b></b><small class="sd"></small>${x.from || x.to ? html`<div class="bwh"><span>${text(either(x.from_to_label, ""))}</span><b class="hi"></b><span class="ar">→</span><b class="ho"></b></div>` : nothing}</div></div>`,
  );
  const tk = pick(el, ".bwtank");
  tk.addEventListener("click", () => {
    if (x.entity) card._moreInfo(text(x.entity));
  });
  return () => {
    const v = num(x.entity);
    const isLow = v < low;
    tk.style.setProperty("--s", String(finite(v) ? Math.max(0, Math.min(1, v / 100)) : 0));
    tk.classList.toggle("low", isLow);
    tk.classList.toggle("crit", v < low / 2);
    tk.classList.toggle("full", v >= 55);
    set(tk.querySelector("span"), finite(v) ? `${nf(v)}%` : "–");
    tk.setAttribute("aria-label", `${text(either(x.label, ""))} ${c.fmt(x.entity)}`.trim());
    const b = pick(el, ".bwsalt b");
    set(b, isLow ? either(either(x.low_text, x.label), "") : either(x.label, ""));
    b.classList.toggle("low", isLow);
    set(
      el.querySelector(".sd"),
      x.detail ? [x.detail_label, c.show(x.detail)].filter(Boolean).join(" ") : "",
    );
    if (x.from) set(el.querySelector(".hi"), c.fmt(x.from));
    if (x.to) set(el.querySelector(".ho"), c.fmt(x.to));
  };
}

// ---------- a machine's program ----------

function timer(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, st, on, set } = c;
  const ic = card._ic.bind(card);
  const S = { run: strs(x.running ?? "run"), pause: strs(x.paused ?? "pause") };
  const C: Readonly<Record<string, unknown>> = {
    start: "run",
    pause: "pause",
    stop: "stop",
    ...yaml(x.commands),
  };
  const PH = list(x.phases)
    .filter(isYaml)
    .filter((p) => !!p.name);
  const hm = (t: number): string =>
    new Date(t).toLocaleTimeString(c.L(), {
      hour: "2-digit",
      minute: "2-digit",
      hour12: c.hour12(),
    });
  paint(
    el,
    html`<div class="lnhero"><div class="lndoor" role="img"><div class="lt"></div></div><div class="lninfo"><b></b><small></small><div class="lnph"></div></div></div><div class="lnbtns"></div><div class="lnhint"></div>`,
  );
  const hero = pick(el, ".lnhero");
  const btns = pick(el, ".lnbtns");
  const hint = pick(el, ".lnhint");
  pick(hero, ".lndoor").addEventListener("click", () => {
    const k = either(x.end, x.state);
    if (k) card._moreInfo(text(k));
  });
  // command: a select whose options start, pause and stop it; or buttons: { start, pause, stop,
  // resume } (resume: default start)
  const B = isYaml(x.buttons) ? x.buttons : null;
  const cdom = text(x.command).split(".")[0] ?? "";
  const send = (o: unknown): void => {
    if (B) {
      const id =
        o === C.start
          ? B.start
          : o === C.pause
            ? B.pause
            : o === C.stop
              ? B.stop
              : o === "resume"
                ? either(B.resume, B.start)
                : null;
      if (id) card._svc("button", "press", { entity_id: id });
    } else card._svc(cdom, "select_option", { entity_id: x.command, option: o });
  };
  const canCmd = !!x.command || !!B;
  if (canCmd) {
    paint(
      btns,
      html`<button type="button" class="qs go"><ha-icon icon=${ic("start")}></ha-icon><span><b></b></span></button><button type="button" class="qs stop"><ha-icon icon=${ic("stop")}></ha-icon><span><b>Stop</b><small>Hold to stop</small></span></button>`,
    );
    const go = pick<HTMLButtonElement>(btns, ".go");
    const stop = pick<HTMLButtonElement>(btns, ".stop");
    go.addEventListener("click", () => {
      const m = st(x.state)?.state;
      send(among(S.run, m) ? C.pause : among(S.pause, m) && B ? "resume" : C.start);
      card._ok(go);
    });
    card._hold(
      stop,
      () => {
        card._ok(stop);
      },
      () => {
        send(C.stop);
        card._ok(stop);
      },
    );
  }
  const doneH = finite(Number(x.done_hours)) ? Number(x.done_hours) : 3;
  return () => {
    const m = st(x.state)?.state;
    const job = st(x.phase)?.state;
    const fin = Date.parse(String(st(x.end)?.state));
    const now = Date.now();
    const left = finite(fin) ? Math.round((fin - now) / 60000) : NaN;
    const down = !st(x.state) || m === "unavailable";
    const run = among(S.run, m);
    const pause = among(S.pause, m);
    const after = on(x.finishing);
    const done =
      !run && !pause && !down && finite(fin) && fin <= now && now - fin < doneH * 3600000;
    const jobTxt = job && c.ok(x.phase) && job !== "none" ? optText(c, x.phase, job) : "";
    const remote = x.remote ? on(x.remote) : true;
    hero.className =
      "lnhero" + (run ? " run" : pause ? " pause" : after ? " att" : done ? " done" : "");
    const lt = pick(hero, ".lt");
    const dur = machineTimeLeft(left);
    const key =
      run || pause ? `t|${dur}|${String(pause)}` : done || after ? "done" : down ? "down" : "off";
    if (lt.dataset.k !== key) {
      lt.dataset.k = key;
      paint(
        lt,
        run || pause
          ? html`<b>${finite(left) && left > 0 ? dur : "–"}</b><small>${pause ? "paused" : "left"}</small>`
          : html`${done || after || down || !x.picture ? html`<ha-icon icon=${ic(done || after ? "machine_done" : down ? "offline" : "machine_off")}></ha-icon>` : pic(x.picture, "door")}<small>${done || after ? "Done" : down ? "Unavailable" : "Off"}</small>`,
      );
    }
    const cur = PH.findIndex((p) => among(strs(p.states), job));
    set(
      hero.querySelector(".lninfo b"),
      run || pause
        ? jobTxt || (pause ? "Paused" : "Running")
        : after
          ? c.label({ entity: x.finishing, label: x.finishing_label })
          : done
            ? "Done"
            : down
              ? "Unavailable"
              : "Off",
    );
    set(
      hero.querySelector(".lninfo > small"),
      (run || pause) && finite(fin) && left > 0
        ? `Ready at ${hm(fin)}`
        : done
          ? `Finished at ${hm(fin)}`
          : !after && finite(fin) && !down
            ? `Last run finished ${c.ago(new Date(fin).toISOString())}`
            : "",
    );
    const ph = pick(hero, ".lnph");
    const pk = run || pause ? `${String(cur)}|${String(job)}` : "";
    if (ph.dataset.k !== pk) {
      ph.dataset.k = pk;
      if (run || pause)
        paint(
          ph,
          html`${PH.map((p, i) => html`<div class=${i < cur ? "past" : i === cur ? "now" : ""}><i></i>${text(p.name)}</div>`)}`,
        );
      else ph.replaceChildren();
    }
    if (canCmd) {
      const go = pick<HTMLButtonElement>(btns, ".go");
      const stop = pick<HTMLButtonElement>(btns, ".stop");
      pick(go, "ha-icon").setAttribute("icon", ic(run ? "pause" : "start"));
      set(go.querySelector("b"), run ? "Pause" : pause ? "Continue" : "Start");
      go.disabled = down || !remote;
      stop.disabled = down || !remote || !(run || pause);
    }
    set(
      hint,
      down || remote || !canCmd
        ? ""
        : either(
            x.remote_off_text,
            "Remote control is off on the machine. Turn it on there to start, pause or change it from here.",
          ),
    );
  };
}

// ---------- a motion sensor ----------

function presence(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, st, on, set } = c;
  const sensors = entities(x.sensors);
  const main = either(x.occupancy, sensors[0]?.entity);
  const ss = sensors.map((s) => s.entity);
  const w = document.createElement("div");
  w.className = "pres";
  el.appendChild(w);
  paint(
    w,
    html`<div class="prs"><span class="pri">${pic(either(x.icon, card._ic("motion")))}</span><div><b></b><small></small></div></div>
      <div class="prsn">${sensors.map((_, i) => html`<button type="button" class="prc" data-i=${i}><i></i><span></span><small></small></button>`)}</div>`,
  );
  pick(w, ".prs").addEventListener("click", () => {
    if (main) card._moreInfo(text(main));
  });
  const rows = sensors.map((s, i) => {
    const b = pick<HTMLButtonElement>(w, `.prc[data-i="${String(i)}"]`);
    b.addEventListener("click", () => {
      card._moreInfo(text(s.entity));
    });
    return { s, b };
  });
  const since = (id: unknown): number => Date.parse(String(st(id)?.last_changed));
  const down = (id: unknown): boolean => {
    const s = st(id);
    return !s || ["unavailable", "unknown"].includes(s.state);
  };
  let tm: ReturnType<typeof setTimeout> | undefined;
  return () => {
    // without an occupancy of its own: occupied while any sensor sees someone - since the first
    // of those that does, else since the last one stopped
    const own = !!x.occupancy;
    const up = own ? [] : ss.filter((id) => !down(id));
    const off = own ? down(main) : !up.length;
    const yes = !off && (own ? on(main) : up.some(on));
    const t = own
      ? since(main)
      : yes
        ? Math.min(...up.filter(on).map(since))
        : Math.max(...up.map(since));
    w.classList.toggle("on", yes);
    w.classList.toggle("off", off);
    set(w.querySelector(".prs b"), off ? "Offline" : yes ? "Occupied" : "Clear");
    set(
      w.querySelector(".prs small"),
      off
        ? "The sensor doesn't answer"
        : finite(t)
          ? `${yes ? "For" : "Clear for"} ${presenceDuration(Date.now() - t)}`
          : "",
    );
    for (const { s, b } of rows) {
      const d = down(s.entity);
      const o = !d && on(s.entity);
      const ts = since(s.entity);
      b.classList.toggle("on", o);
      b.classList.toggle("off", d);
      set(b.querySelector("span"), s.label ?? c.label(s));
      set(
        b.querySelector("small"),
        d
          ? "Offline"
          : o
            ? "Sees someone"
            : finite(ts)
              ? `Seen ${c.ago(st(s.entity)?.last_changed)}`
              : "–",
      );
    }
    // the minutes count on while the window is open: once more when the next one is up
    clearTimeout(tm);
    if (finite(t) && w.isConnected)
      tm = setTimeout(
        () => {
          if (w.isConnected) c.redraw();
        },
        60000 - ((Date.now() - t) % 60000) + 50,
      );
  };
}

// ---------- a room's climate on a dial ----------

/** Measures the text of an element as the font in use draws it: its top, baseline and line. */
function textBox(
  cx: CanvasRenderingContext2D,
  e: Element,
  t: string,
): { top: number; base: number; lh: number } {
  const cs = getComputedStyle(e);
  cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const r = cx.measureText(t);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize);
  const base = (lh - (r.fontBoundingBoxAscent + r.fontBoundingBoxDescent)) / 2 + r.fontBoundingBoxAscent;
  return { top: base - r.actualBoundingBoxAscent, base, lh };
}

function thermostat(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, st, num, nf, set } = c;
  const ic = card._ic.bind(card);
  const cl = typeof x.entity === "string" && x.entity.startsWith("climate.") ? x.entity : null;
  const tid = either(x.temperature, null);
  paint(
    el,
    html`<div class="thero"><div class="talert"></div><div class="tin"><div class="tdial"><svg viewBox="0 0 200 200" aria-hidden="true"><path class="tk"/><path class="tf"/><circle class="tcur" r="3.2"/><circle class="tknob" r="9"/></svg>
        <div class="tmid"><small class="tst"></small><div class="tbig"><span class="ti">–</span><span class="tu"><small class="tun"></small><small class="tdec"></small></span></div><div class="tsub"></div></div>
        ${cl ? html`<div class="tset"><button type="button" class="tstep" data-d="-1" aria-label="Lower">−</button><button type="button" class="tstep" data-d="1" aria-label="Higher">+</button></div>` : ""}</div>
      <div class="tq"></div></div></div>`,
  );
  const A0 = DIAL.start;
  const SW = DIAL.sweep;
  pick(el, ".tk").setAttribute("d", dialArc(A0, A0 + SW));
  pick(el, ".tmid").addEventListener("click", () => {
    card._moreInfo(cl ?? (tid == null ? null : text(tid)));
  });
  // in the dial: the air (a climate's own temperature, or temperature:) and the floor
  const sub = pick(el, ".tsub");
  const air = cl ? tid : null;
  const mk = (icon: string, id: unknown): HTMLElement => {
    const e = document.createElement("span");
    paint(e, html`<ha-icon icon=${icon}></ha-icon><b></b>`);
    if (id)
      e.addEventListener("click", (ev) => {
        ev.stopPropagation();
        card._moreInfo(text(id));
      });
    sub.appendChild(e);
    return e;
  };
  const sAir = cl ? mk(ic("air_temperature"), either(air, cl)) : null;
  const sFlr = x.floor ? mk(ic("floor_temperature"), x.floor) : null;
  // by it: humidity and CO2, each with its scale
  const Q = (
    [
      ["humidity", ic("humidity"), "Humidity"],
      ["co2", ic("co2"), "CO₂"],
    ] as const
  ).filter(([k]) => x[k]);
  const q = pick(el, ".tq");
  const qi = new Map<string, HTMLButtonElement>();
  q.style.setProperty("--n", String(Q.length));
  for (const [k, icon, label] of Q) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tqi";
    b.setAttribute("aria-label", label);
    paint(
      b,
      html`<ha-icon icon=${icon}></ha-icon><b>–</b><span class="x"></span><span class="bar"></span>`,
    );
    b.addEventListener("click", () => {
      card._moreInfo(text(x[k]));
    });
    q.appendChild(b);
    qi.set(k, b);
  }
  const comfort = list(x.comfort);
  const [cLo = 40, cHi = 60] = comfort.length === 2 ? comfort.map(Number) : [40, 60];
  const coHi = Number(x.co2_high ?? 1000);
  const coVh = Number(x.co2_very_high ?? 1400);
  const bar = (
    b: HTMLElement,
    lo: number,
    hi: number,
    v: number,
    zones: readonly (readonly [number, number, string])[],
  ): void => {
    const e = pick(b, ".bar");
    const at = (w: number): string =>
      `${String((100 * (Math.max(lo, Math.min(hi, w)) - lo)) / (hi - lo))}%`;
    e.style.visibility = finite(v) ? "" : "hidden";
    if (!finite(v)) return;
    const z = zones
      .map(
        ([a, z2, col]) =>
          `<i style="left:${at(a)};width:calc(${at(z2)} - ${at(a)});background:${col}"></i>`,
      )
      .join("");
    if (e.dataset.z !== z) {
      paint(
        e,
        html`${zones.map(([a, z2, col]) => html`<i style="left:${at(a)};width:calc(${at(z2)} - ${at(a)});background:${col}"></i>`)}<i class="mk"></i>`,
      );
      e.dataset.z = z;
    }
    pick(e, ".mk").style.left = at(v);
  };
  // a target just set shows at once, until Home Assistant has it
  let pend: { v: number; t: number } | null = null;
  const tgt = (): number => {
    const v = Number(attr(st(cl), "temperature"));
    if (pend && (Math.abs(v - pend.v) < 1e-6 || Date.now() - pend.t > 15000)) pend = null;
    return pend ? pend.v : v;
  };
  const steps = [...el.querySelectorAll<HTMLButtonElement>(".tstep")];
  for (const b of steps)
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const s = st(cl);
      if (!s || s.state === "unavailable") return;
      const a = s.attributes;
      const step = Number(a.target_temp_step) || (a.temperature_unit === "°F" ? 1 : 0.5);
      const t = tgt();
      if (!finite(t)) return;
      const v = stepValue(
        t,
        step,
        Number(b.dataset.d),
        Number(a.min_temp) || 7,
        Number(a.max_temp) || 35,
      );
      pend = { v, t: Date.now() };
      card._svc("climate", "set_temperature", { entity_id: cl, temperature: v });
      card._ok(b);
      c.redraw();
    });
  const is = (w: unknown, dflt: boolean): boolean => {
    if (!w) return dflt;
    const s = typeof w === "string" ? { entity: w } : yaml(w);
    const v = st(s.entity)?.state;
    return (
      v != null &&
      strs(s.is ?? (String(s.entity).startsWith("binary_sensor.") ? "on" : "heating")).includes(v)
    );
  };
  // SVG elements have no hidden
  const shown = (e: SVGElement, v: boolean): boolean => {
    e.style.display = v ? "" : "none";
    return v;
  };
  // the unit's top level with the digits' top and the decimal's baseline with theirs, measured
  // from the font in use: the boxes of text in two sizes do not line up by themselves
  const fit = (): void => {
    const ti = pick(el, ".ti");
    if (!ti.isConnected || !ti.offsetHeight) return;
    const cx = measurer();
    if (!cx) return;
    const I = textBox(cx, ti, "0");
    const U = textBox(cx, pick(el, ".tun"), "°C");
    const D = textBox(cx, pick(el, ".tdec"), "0");
    const tu = pick(el, ".tu");
    tu.style.paddingTop = `${Math.max(0, I.top - U.top).toFixed(1)}px`;
    tu.style.paddingBottom = `${Math.max(0, I.lh - I.base - (D.lh - D.base)).toFixed(1)}px`;
  };
  if ("fonts" in document) void document.fonts.ready.then(() => requestAnimationFrame(fit));
  let fitted = false;
  return () => {
    if (!fitted && el.isConnected && el.offsetHeight) {
      fitted = true;
      requestAnimationFrame(fit);
    }
    const s = st(cl);
    const a = s?.attributes ?? {};
    const cur = air ? num(air) : cl ? Number(a.current_temperature) : num(tid);
    const t = cl ? tgt() : NaN;
    const na = cl ? !s || s.state === "unavailable" : !st(tid) || !finite(cur);
    const heat = !!cl && is(x.heating, a.hvac_action === "heating");
    const held = is(x.limited, false);
    const off = !!cl && s?.state === "off";
    // alerts: what is wrong with the thermostat (its warning, error, battery), while on
    {
      const box = pick(el, ".talert");
      const onA = entities(x.alerts).filter((w) => w.entity && st(w.entity)?.state === "on");
      const k = onA.map((w) => text(w.entity)).join();
      if (box.dataset.k !== k) {
        box.dataset.k = k;
        box.replaceChildren();
        for (const w of onA) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = w.level === "warning" ? "warning" : "";
          paint(b, html`<ha-icon icon=${text(either(w.icon, ic("alert")))}></ha-icon><span></span>`);
          pick(b, "span").textContent = c.label(w);
          b.addEventListener("click", () => {
            card._moreInfo(text(w.entity));
          });
          box.appendChild(b);
        }
      }
    }
    // the large number: what it is set to (a climate), else what it measures; the unit over the
    // decimal, as Home Assistant does
    const big = cl ? t : cur;
    const u = text(
      cl
        ? either(a.temperature_unit, "°C")
        : either(attr(st(tid), "unit_of_measurement"), "°C"),
    );
    const dec = cl ? ((Number(a.target_temp_step) || 0.5) < 1 ? 1 : 0) : 1;
    if (finite(big)) {
      const [ip, dp] = nf(big, dec).split(/[.,](?=\d+$)/);
      set(el.querySelector(".ti"), ip);
      set(el.querySelector(".tdec"), dp ? `${nf(1.5, 1).replace(/\d/g, "")}${dp}` : "");
    } else {
      set(el.querySelector(".ti"), "–");
      set(el.querySelector(".tdec"), "");
    }
    set(el.querySelector(".tun"), finite(big) ? u : "");
    const ts = pick(el, ".tst");
    set(
      ts,
      na
        ? "Unavailable"
        : off
          ? "Off"
          : held
            ? "Floor-limited"
            : heat
              ? "Heating"
              : cl
                ? "Idle"
                : either(x.state_text, ""),
    );
    ts.classList.toggle("att", held);
    if (sAir) set(sAir.querySelector("b"), finite(cur) ? `${nf(cur, 1)}°` : "–");
    if (sFlr) {
      set(sFlr.querySelector("b"), finite(num(x.floor)) ? `${nf(num(x.floor), 1)}°` : "–");
      sFlr.classList.toggle("on", heat);
    }
    // the ring: to what it is set to, lit while it heats; for a sensor, to what it measures in
    // its own colour
    const vals = [cur, t].filter(finite);
    const lo = Math.floor(
      Math.min(
        x.min != null
          ? Number(x.min)
          : cl
            ? Math.max(Number(a.min_temp) || 5, 10)
            : Math.min(...vals) - 8,
        ...vals,
      ),
    );
    const hi = Math.ceil(
      Math.max(
        x.max != null
          ? Number(x.max)
          : cl
            ? Math.min(Number(a.max_temp) || 35, 30)
            : Math.max(...vals) + 8,
        ...vals,
      ),
    );
    const ang = (v: number): number =>
      A0 + (SW * (Math.max(lo, Math.min(hi, v)) - lo)) / (hi - lo || 1);
    const f = pick<SVGPathElement>(el, ".tf");
    const cc = pick<SVGCircleElement>(el, ".tcur");
    const kn = pick<SVGCircleElement>(el, ".tknob");
    const col = off || na ? "#ffffff40" : held ? "#ffcf5c" : heat ? "#f2b45c" : "#f2b45c66";
    if (cl && finite(t)) {
      f.setAttribute("d", dialArc(A0, ang(t)));
      f.style.stroke = col;
    } else if (finite(cur)) {
      f.setAttribute("d", dialArc(A0, ang(cur)));
      f.style.stroke = tempColor(cur, x.colors);
    } else f.setAttribute("d", "");
    if (shown(cc, finite(cur) && !!cl)) {
      const [px, py] = dialPoint(ang(cur));
      cc.setAttribute("cx", String(px));
      cc.setAttribute("cy", String(py));
    }
    if (shown(kn, finite(t))) {
      const [px, py] = dialPoint(ang(t));
      kn.setAttribute("cx", String(px));
      kn.setAttribute("cy", String(py));
      kn.style.stroke = off || na ? "#8d99a8" : held ? "#ffcf5c" : "#f2b45c";
    }
    for (const b of steps)
      b.disabled =
        na ||
        !finite(t) ||
        (Number(b.dataset.d) > 0
          ? t >= (Number(a.max_temp) || 35)
          : t <= (Number(a.min_temp) || 7));
    // humidity with the dew point (worked out when no sensor gives it), CO2: the number in the
    // colour of what it means
    const hum = num(x.humidity);
    const dew = x.dew_point
      ? num(x.dew_point)
      : finite(cur) && hum > 0
        ? dewPoint(cur, hum)
        : NaN;
    const put = (
      b: HTMLElement,
      v: number,
      d: number,
      uu: string,
      w: [string, string] | null,
      extra: string,
    ): void => {
      paint(pick(b, "b"), finite(v) ? html`${nf(v, d)}<small>${uu}</small>` : "–");
      b.className = "tqi" + (w ? " " + w[1] : "");
      b.title = w?.[0] ?? "";
      set(b.querySelector(".x"), extra);
    };
    const qh = qi.get("humidity");
    if (qh) {
      put(
        qh,
        hum,
        0,
        "%",
        humidityLevel(hum, cLo, cHi),
        finite(dew) ? `dew point ${nf(dew, 1)}°` : "",
      );
      bar(qh, 0, 100, hum, [[cLo, cHi, "#4ade8066"]]);
    }
    const qc = qi.get("co2");
    if (qc) {
      const v = num(x.co2);
      const w = co2Level(v, coHi, coVh);
      put(qc, v, 0, "ppm", w, w?.[0] ?? "");
      bar(qc, 400, coVh + 400, v, [
        [400, coHi, "#4ade8059"],
        [coHi, coVh, "#ffcf5c66"],
        [coVh, coVh + 400, "#ff8a7a73"],
      ]);
    }
  };
}

// ---------- the rooms of a heating system ----------

function rooms(c: Ctx, el: HTMLElement, x: Yaml): Draw {
  const { card, st, nf, set } = c;
  const all = entities(x.entities);
  paint(
    el,
    html`<div class="sehero"><ha-icon></ha-icon><div><b></b><small></small></div></div><div class="serooms">${all.map((_, i) => html`<button type="button" class="seroom" data-i=${i}><small></small><b></b><em></em></button>`)}</div>`,
  );
  const tiles = all.map((r, i) => {
    const e = pick<HTMLButtonElement>(el, `[data-i="${String(i)}"]`);
    // a room opens its own window (its climate marker's), else Home Assistant's dialog
    e.addEventListener("click", () => {
      const id = r.entity;
      const m =
        typeof id === "string" ? card._climates.find((k) => k.it.climate.includes(id)) : undefined;
      if (m && typeof id === "string" && !m.it.window && m.it.tap !== "more-info") {
        card._drill();
        void card._openClimate(m.it, String(m.it.climate.indexOf(id)));
        return;
      }
      card._moreInfo(text(id));
    });
    return { r, e };
  });
  const hero = pick(el, ".sehero");
  hero.addEventListener("click", () => {
    if (x.mode) card._moreInfo(text(x.mode));
  });
  return () => {
    const act = (r: Yaml): unknown => attr(st(r.entity), "hvac_action");
    const heat = all.filter((r) => act(r) === "heating").length;
    const cool = all.filter((r) => act(r) === "cooling").length;
    const off = c.holds(x.off_if, false);
    const isCool = cool > heat;
    hero.className = "sehero" + (isCool ? " cool" : "") + (off ? " stby" : "");
    const icon = pick(hero, "ha-icon");
    const want = card._ic(off ? "heating_off" : isCool ? "cooling" : "heating");
    if (icon.getAttribute("icon") !== want) icon.setAttribute("icon", want);
    set(
      hero.querySelector("b"),
      off
        ? either(x.off_text, "Off")
        : x.mode && c.ok(x.mode)
          ? c.fmt(x.mode)
          : isCool
            ? "Cooling"
            : "Heating",
    );
    set(
      hero.querySelector("small"),
      all.length
        ? `${String(isCool ? cool : heat)} of ${String(all.length)} rooms ${isCool ? "cooling" : "heating"} now`
        : "",
    );
    for (const { r, e } of tiles) {
      const s = st(r.entity);
      const a = s?.attributes ?? {};
      const cur = Number(a.current_temperature);
      const tg = Number(a.temperature);
      const ac = a.hvac_action;
      set(e.querySelector("small"), c.label(r));
      set(e.querySelector("b"), finite(cur) ? `${nf(cur, 1)}°` : "–");
      set(
        e.querySelector("em"),
        `${ac === "heating" ? "Heating" : ac === "cooling" ? "Cooling" : "Idle"}${finite(tg) ? ` · ${nf(tg, 1)}°` : ""}`,
      );
      e.classList.toggle("on", ac === "heating" || ac === "cooling");
      e.classList.toggle("bad", !s || s.state === "unavailable");
    }
  };
}

/** The pictures a window can have at its top, by the name the YAML gives them. */
export const HEROES: Readonly<Record<string, Part>> = {
  // the same picture, by the name of what it shows
  hvac: airflow,
  // ventilation through the walls: an arrow through each wall where a unit sits, in or out as the
  // mode says
  wall: (c, el, x) => airflow(c, el, { ...x, layout: "wall" }),
  // ventilation with heat recovery: outside to the rooms, from the rooms out, the heat kept in
  // the middle; a level under it
  airflow,
  tank,
  timer,
  presence,
  thermostat,
  rooms,
};
