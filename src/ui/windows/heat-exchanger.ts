/**
 * A heating unit with one or two heat exchangers, such as for district heating, drawn with its
 * water: the supply in and each exchanger's return on the left, the circuits it heats on the right.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { or } from "../../core/values.ts";
import type { HeatCircuit, HeatExchangerHero } from "../../config/windows.ts";
import {
  flowSeconds,
  heatLayout,
  heatPower,
  type ExchangerPlace,
  type HeatLayout,
} from "../../model/heat-exchanger.ts";
import { tempColor } from "../../model/windows.ts";
import { celsius, pic, type Ctx, type Draw } from "./kit.ts";
import { pipe, scheme, STILL, UNKNOWN } from "./scheme.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

/** Water that moves and whose temperature is not measured. */
const UNMEASURED = "#7d8a9a";
/** The seconds from one mark to the next in the supply's pipe, and in water that only goes round. */
const SUPPLY_SECONDS = 1.3;
const ROUND_SECONDS = 2.8;

/** What a circuit does now. */
interface Now {
  readonly k: HeatCircuit;
  readonly used: boolean;
  /** Whether it can be read if it takes heat. */
  readonly sure: boolean;
  readonly round: boolean;
  readonly stopped: boolean;
  /** The colour of each of its waters. */
  readonly feed: string;
  readonly return: string;
  readonly out: string;
  readonly back: string;
  readonly seconds: number;
}

/** The plates of an exchanger, one over the other. */
function plates(l: HeatLayout<Now>, e: ExchangerPlace<Now>): string {
  const out: string[] = [];
  for (let y = e.top + 16; y < e.bottom - 4; y += 11)
    out.push(
      `M${String(l.x + 22)} ${String(y)}L${String(l.x + 9 + l.w / 2)} ${String(y - 7)}L${String(l.x + l.w - 8)} ${String(y)}`,
    );
  return out.join("");
}

function exchanger(l: HeatLayout<Now>, e: ExchangerPlace<Now>, id: string): TemplateResult {
  const n = e.circuit;
  const right = String(l.x + l.w - 4);
  const panel = String(l.panelX + 2);
  const run = n.used ? n.seconds : n.round ? ROUND_SECONDS : null;
  const h = e.bottom - e.top - 8;
  const down = e.return > e.supply;
  return svg`<defs><linearGradient id="${id}a" x1="0" x2="0" y1=${down ? 0 : 1} y2=${down ? 1 : 0}><stop offset="0" stop-color=${n.feed}/><stop offset="1" stop-color=${n.return}/></linearGradient>
      <linearGradient id="${id}b"><stop offset="0" stop-color=${n.feed}/><stop offset="1" stop-color=${n.out}/></linearGradient></defs>
    ${pipe(`M${String(l.x + 6)} ${String(e.return)}H0`, n.return, n.used ? n.seconds : null)}
    ${pipe(`M${right} ${String(e.out)}H${panel}`, n.out, run)}
    ${pipe(`M${panel} ${String(e.back)}H${right}`, n.back, run)}
    <rect class="hxu" x=${l.x} y=${e.top} width=${l.w} height=${e.bottom - e.top} rx="12"/>
    <rect x=${l.x + 17} y=${e.top + 4} width=${l.w - 21} height=${h} rx="7" fill="url(#${id}b)" opacity=${n.used ? 0.9 : 0.3}/>
    <rect x=${l.x + 4} y=${e.top + 4} width="10" height=${h} rx="5" fill="url(#${id}a)"/>
    ${n.used ? svg`<path class="hxr" style="--s:${n.seconds}s" d="M${l.x + 9} ${e.supply}V${e.return}"/>` : nothing}
    <path class="hxl ${n.used ? "on" : ""}" d=${plates(l, e)}/>`;
}

/** The height of a row of values, and the room over the first that takes no tap of its own. */
const ROW = 15.6;
const OVER = 18;
/** The room under the last row: to the valve's bar, or to the panel's edge where there is none. */
const TO_BAR = 5;
const TO_EDGE = 10;
/** The least of a row on either side of its middle that is its own. */
const MIDDLE = 2;

/**
 * How far over and under itself each of some rows takes a tap, in pixels: 24 of the screen's in
 * all where there is room, else what there is in equal parts; side by side, each with its row's
 * middle in it.
 *
 * @param under - The room under the last row.
 */
export function tapRows(
  n: number,
  scale: number,
  under: number,
): readonly { up: number; down: number }[] {
  const end = n * ROW + under;
  // the first row reaches up as far as it needs, so the others share what is under its middle
  const room = n > 1 ? (end - ROW / 2 - MIDDLE) / (n - 1) : 24 / scale;
  const high = Math.min(24 / scale, room);
  return Array.from({ length: n }, (_, i) => {
    const bottom = end - (n - 1 - i) * high;
    const own = i ? high : Math.min(24 / scale, bottom + OVER);
    return { up: i * ROW - bottom + own, down: bottom - (i + 1) * ROW };
  });
}

/** Builds the heating unit in its element, and returns what draws it on every update. */
export function heatExchanger(c: Ctx, el: HTMLElement, x: HeatExchangerHero): Draw {
  const { num, nf } = c;
  const ic = c.card.icons.of.bind(c.card.icons);
  const all = (k: HeatCircuit): (string | undefined)[] => [
    k.temperature,
    k.return,
    k.valve,
    k.flow,
    k.pump,
  ];
  // the rows a panel may have, so that the drawing does not change its height with its state
  const rows = Math.max(
    0,
    ...x.circuits.map(
      (k) => [k.target ?? k.power ?? k.flow, k.back, k.pump].filter((id) => !!id).length,
    ),
  );

  const ids = [x.supply, ...x.circuits.flatMap(all)];
  return scheme(c, el, x, ids, ({ width, scale, known, tap, uid }) => {
    const deg = (v: number): string => (finite(v) ? `${nf(v, Math.abs(v) < 100 ? 1 : 0)}°` : "–");

    const still = known ? STILL : UNKNOWN;
    const supply = num(x.supply);
    const color = (id: string | undefined): string => {
      const v = celsius(c, num(id), id);
      return finite(v) ? tempColor(v, x.temp_colors) : UNMEASURED;
    };
    const now = x.circuits.map((k): Now => {
      const stopped = known && c.known(k.stopped_if) === true;
      const use = known ? c.known(k.in_use_if) : null;
      const used = !stopped && use === true;
      const round = !stopped && use === false && c.known(k.circulating_if) === true;
      const of = (id: string | undefined): string => (used ? color(id) : still);
      return {
        k,
        used,
        sure: use !== null,
        round,
        stopped,
        feed: of(x.supply),
        return: of(k.return),
        out: of(k.temperature),
        back: round ? UNMEASURED : of(k.back),
        seconds: flowSeconds(num(k.valve)),
      };
    });
    const any = now.some((n) => n.used);

    const l = heatLayout(width, now, rows);
    const feeds = l.exchangers.map((e) => {
      const n = e.circuit;
      const d =
        now.length > 1
          ? `M${String(l.split)} ${String(l.supply)}V${String(e.supply)}H${String(l.x + 6)}`
          : `M${String(l.split)} ${String(l.supply)}H${String(l.x + 6)}`;
      return { used: n.used, pipe: pipe(d, n.feed, n.used ? n.seconds : null) };
    });
    // where the supply splits, the water that moves lies over the water that stands
    feeds.sort((a, b) => Number(a.used) - Number(b.used));

    const panel = (n: Now, i: number): TemplateResult => {
      const k = n.k;
      const [v, unit] = c.val(k.temperature, 1);
      // the rows over the valve, each given the place where it takes a tap once they are counted
      type Row = (style: string) => TemplateResult;
      const row =
        (id: string | undefined, name: string, value: string, cls = ""): Row =>
        (style) =>
          tap(`hxq ${cls}`, id, html`<span>${name}</span><em>${value}</em>`, style);
      const kw = heatPower(
        num(k.flow),
        c.st(k.flow)?.attributes.unit_of_measurement,
        num(k.temperature),
        num(k.back),
        c.st(k.temperature)?.attributes.unit_of_measurement,
      );
      const power = !n.used
        ? null
        : k.power && c.ok(k.power)
          ? row(k.power, t("power"), c.fmt(k.power))
          : finite(kw)
            ? row(k.flow, t("power"), `${nf(kw, 0)} kW`)
            : null;
      const says = !known
        ? t("unknownWho")
        : n.stopped
          ? k.stopped_text
          : n.used
            ? [k.in_use_text, k.flow && c.ok(k.flow) ? c.fmt(k.flow) : ""]
                .filter(Boolean)
                .join(" · ")
            : n.round
              ? k.circulating_text
              : n.sure
                ? k.idle_text
                : t("unknownWho");
      const open = num(k.valve);
      const pumpSays = !c.ok(k.pump) ? "–" : c.on(k.pump) ? t("running") : t("stopped");
      const lines = [
        power ?? (k.target ? row(k.target, t("heatTarget"), deg(num(k.target))) : null),
        n.used && k.back && c.ok(k.back) ? row(k.back, k.back_label, deg(num(k.back))) : null,
        k.pump
          ? row(
              k.pump,
              t("pump"),
              pumpSays,
              n.stopped && c.ok(k.pump) && !c.on(k.pump) ? "hxcrit" : "",
            )
          : null,
      ].filter((r) => !!r);
      const taps = tapRows(lines.length, scale, k.valve ? TO_BAR : TO_EDGE);
      return html`<div class="hxc ${n.used ? "on" : ""} ${n.stopped ? "hxcrit" : ""}" style="--c:${n.out};top:${10 + i * (l.panelH + 12)}px;width:${l.panelW}px;height:${l.panelH}px">
        <div class="hxn">${pic(or(k.icon, ic("heating")))}<span>${k.name}</span></div>
        ${tap("hxb", k.temperature, html`${c.ok(k.temperature) ? v : "–"}${c.ok(k.temperature) && unit ? html`<u>${unit}</u>` : nothing}`)}
        <div class="hxs"><i></i><span>${says}</span></div>
        ${lines.map((r, j) => r(`--up:${String(taps[j]?.up)};--down:${String(taps[j]?.down)}`))}
        ${k.valve ? tap("hxv", k.valve, html`<span class="hxg"><i style="width:${finite(open) ? Math.max(0, Math.min(100, open)) : 0}%"></i></span><span class="hxq"><span>${t("valve")}</span><em>${c.ok(k.valve) ? c.fmt(k.valve) : "–"}</em></span>`, `--up:${String(-TO_BAR)};--down:10`) : nothing}
      </div>`;
    };
    const side = (id: string | undefined, name: string, top: number, used: boolean): unknown =>
      id
        ? tap(
            `hxd ${used ? "" : "no"}`,
            id,
            html`<small>${name}</small><b>${deg(num(id))}</b>`,
            `top:${String(top)}px`,
          )
        : nothing;
    return {
      height: l.height,
      drawing: html`<svg viewBox="0 0 ${l.width} ${l.height}" width=${l.width} height=${l.height} role="img" aria-label=${t("heatThroughUnit")}>
          ${feeds.map((f) => f.pipe)}
          ${l.exchangers.map((e, i) => exchanger(l, e, `${uid}-${String(i)}`))}
          ${pipe(`M0 ${String(l.supply)}H${String(l.split)}`, any ? color(x.supply) : still, any ? SUPPLY_SECONDS : null)}
        </svg>
        ${side(x.supply, t("supplyIn"), l.label, any)}
        ${l.exchangers.map((e, i) => {
          const n = e.circuit;
          const k = n.k;
          const cooled = supply - num(k.return);
          return html`${side(k.return, t("supplyReturn"), e.label, n.used)}
          ${n.used && finite(cooled) ? tap("hxk", k.return, html`<small>${t("cooledBy")}</small><b>${deg(cooled)}</b>`, `left:${String(l.x + l.w / 2)}px;top:${String((e.top + e.bottom) / 2)}px`) : nothing}
          ${k.pump ? tap(`hxm ${n.stopped ? "hxcrit" : c.on(k.pump) ? "run" : ""}`, k.pump, html`<ha-icon icon=${ic("pump")} aria-label=${t("pump")}></ha-icon>`, `left:${String((l.x + l.w + l.panelX) / 2)}px;top:${String(e.back)}px`) : nothing}
          ${panel(n, i)}`;
        })}`,
    };
  });
}
