/**
 * A UPS drawn with what flows in it: the mains on the left, what it feeds on the right, and its
 * battery under the line between them.
 *
 * @packageDocumentation
 */

import { html, nothing, svg } from "lit";
import type { UpsHero } from "../../config/windows.ts";
import { minutesOf, nearlyEmpty, shutdownMinutes } from "../../model/ups.ts";
import { convert } from "../../model/units.ts";
import { isEnt, type Ctx, type Draw } from "./kit.ts";
import { pipe, scheme, STILL, UNKNOWN } from "./scheme.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

const MAINS = "#4cd07d";
const BATTERY = "#ffb648";
const WARN = "#ffcf5c";
const CRIT = "#ff5a4f";

/** The drawing's height, the line from the mains to the load, and the battery's top and bottom. */
const HEIGHT = 232;
const LINE = 46;
const TOP = 112;
const BOTTOM = 216;
/** The seconds from one mark to the next on the line, and into the battery. */
const FLOW_SECONDS = 1.3;
const CHARGE_SECONDS = 1.8;

/** Builds the UPS in its element, and returns what draws it on every update. */
export function ups(c: Ctx, el: HTMLElement, x: UpsHero): Draw {
  const { num, nf } = c;
  const ic = c.card.icons.of.bind(c.card.icons);
  const entity = (v: unknown): string | undefined => (isEnt(v) ? v : undefined);
  /** A value given as an entity or as the number itself. */
  const given = (v: unknown): number => (isEnt(v) ? num(v) : v == null ? NaN : Number(v));
  const time = (id: string): number => minutesOf(num(id), c.st(id)?.attributes.unit_of_measurement);
  const ids = [x.battery, x.runtime, x.load, x.power, x.input_voltage, x.output_voltage];

  return scheme(c, el, x, ids, ({ width, known, mark, tap }) => {
    const source = known ? c.known(x.on_battery_if) : null;
    const cut = source === true;
    const charging = known && !cut && c.known(x.charging_if) === true;
    const off = known ? "" : "no";
    const still = known ? STILL : UNKNOWN;
    const sure = source !== null;
    const main = sure ? MAINS : still;
    const feed = cut ? BATTERY : main;

    const charge = num(x.battery);
    const low = given(x.low_battery);
    const runtime = x.runtime ? time(x.runtime) : NaN;
    const lowRuntime = isEnt(x.low_runtime) ? time(x.low_runtime) : given(x.low_runtime);
    const shutdown = shutdownMinutes(runtime, charge, low, lowRuntime);
    const marked = mark(x.battery);
    const fill =
      marked === "hxcrit" || nearlyEmpty(charge, low)
        ? CRIT
        : marked
          ? WARN
          : cut
            ? BATTERY
            : MAINS;

    const wide = width > 430;
    const panel = wide ? 190 : 142;
    const load = width - 10 - panel;
    const mains = wide ? 64 : 42;
    const mid = (mains + load) / 2 + (wide ? 0 : 8);
    const half = wide ? 42 : 33;
    const room = BOTTOM - TOP - 10;
    const at = (p: number): number => BOTTOM - 5 - (room * Math.max(0, Math.min(100, p))) / 100;
    const gap = (mains + 27 + mid) / 2;
    const line = (from: number, to: number): string =>
      `M${String(from)} ${String(LINE)}H${String(to)}`;
    const down = `M${String(mid)} ${String(LINE + 4)}V${String(TOP - 6)}`;
    const up = `M${String(mid)} ${String(TOP - 6)}V${String(LINE + 4)}`;

    /** An entity's power in W; as it is where its unit is none of power. */
    const inWatts = (id: unknown): number => {
      const w = convert(num(id), c.st(id)?.attributes.unit_of_measurement, "W");
      return finite(w) ? w : num(id);
    };
    const nominal = isEnt(x.nominal_power) ? inWatts(x.nominal_power) : given(x.nominal_power);
    const measured = inWatts(x.power);
    const own = finite(convert(1, c.st(x.power)?.attributes.unit_of_measurement, "W"));
    const share = finite(num(x.load)) ? num(x.load) : (measured / nominal) * 100;
    const watts = (num(x.load) * nominal) / 100;
    const [use, unit] =
      x.power && c.ok(x.power)
        ? own
          ? [nf(measured, 0), "W"]
          : c.val(x.power, 0)
        : finite(watts)
          ? [nf(watts, 0), "W"]
          : finite(share)
            ? [nf(share, 0), "%"]
            : ["–", ""];

    return {
      height: HEIGHT,
      ...(x.runtime
        ? {
            above: tap(
              `upt ${cut ? "cut" : ""} ${off}`,
              x.runtime,
              html`<ha-icon icon=${ic("battery_lasts")}></ha-icon><span><small>${t(cut ? "batteryLasts" : "batteryWouldLast")}</small><b>${finite(runtime) ? html`${nf(runtime, 0)}<u>min</u>` : "–"}</b>${finite(shutdown) ? html`<em>${t(cut ? "shutdownIn" : "shutdownAfter", { n: nf(Math.round(shutdown), 0) })}</em>` : nothing}</span>`,
            ),
          }
        : {}),
      drawing: html`<svg class="ups" viewBox="0 0 ${width} ${HEIGHT}" width=${width} height=${HEIGHT} role="img" aria-label=${t("powerThroughUnit")}>
          ${
            cut
              ? svg`${pipe(line(mains + 27, gap - 9), CRIT, null)}${pipe(line(gap + 9, mid), still, null)}<path d="M${gap - 6} ${LINE - 8}l12 16m0 -16l-12 16" stroke=${CRIT} stroke-width="3.5" stroke-linecap="round"/>`
              : pipe(line(mains + 27, mid), main, sure ? FLOW_SECONDS : null)
          }
          ${pipe(line(mid, load + 2), feed, sure ? FLOW_SECONDS : null)}
          ${charging ? pipe(down, MAINS, CHARGE_SECONDS) : pipe(up, cut ? BATTERY : still, cut ? FLOW_SECONDS : null)}
          <circle cx=${mid} cy=${LINE} r="9" fill="#18212c" stroke=${feed} stroke-width="3"/>
          <rect x=${mid - 13} y=${TOP - 8} width="26" height="9" rx="3" fill="#5a6573"/>
          <rect x=${mid - half} y=${TOP} width=${half * 2} height=${BOTTOM - TOP} rx="12" fill="#0d131b" stroke="#7d8a9a" stroke-width="2.5"/>
          ${finite(charge) ? svg`<rect class="upf" x=${mid - half + 5} y=${at(charge)} width=${half * 2 - 10} height=${BOTTOM - 5 - at(charge)} rx=${Math.min(8, (BOTTOM - 5 - at(charge)) / 2)} fill=${fill} opacity=".92"/>` : nothing}
          ${finite(low) ? svg`<path class="upd" d="M12 ${at(low)}H${mid + half}" stroke="#fff" stroke-opacity=".75" stroke-width="1.6" stroke-dasharray="4 4"/>` : nothing}
        </svg>
        ${tap(
          `upm ${cut ? "cut" : ""} ${off}`,
          x.input_voltage,
          html`<i><ha-icon icon=${ic(cut ? "mains_off" : "mains")}></ha-icon></i><span><small>${t("mains")}</small>${cut ? html`<b>${t(wide ? "noPower" : "noPowerShort")}</b>` : x.input_voltage ? html`<b>${c.ok(x.input_voltage) ? c.val(x.input_voltage, 0).join(" ") : "–"}</b>` : nothing}</span>`,
          `--c:${cut ? CRIT : main};left:${String(mains)}px;top:${String(LINE - 27)}px`,
        )}
        ${finite(low) ? tap("upl", entity(x.low_battery), html`<b>${nf(low, 0)} %</b>${t("shutdownStarts")}`, `bottom:${String(HEIGHT - at(low) + 4)}px;max-width:${String(mid - half - 16)}px`) : nothing}
        ${tap(`upb ${off}`, x.battery, finite(charge) ? `${nf(charge, 0)}%` : "–", `left:${String(mid - half)}px;top:${String(TOP)}px;width:${String(half * 2)}px;height:${String(BOTTOM - TOP - 16)}px`, undefined, t("batteryCharge", { p: finite(charge) ? `${nf(charge, 0)}%` : "–" }))}
        <div class="upe ${off}" style="--c:${feed};width:${panel}px">
          <div class="hxn"><ha-icon icon=${ic("load")}></ha-icon><span>${t("powerUse")}</span></div>
          ${tap(
            "upr",
            x.power ?? x.load,
            html`<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="#ffffff1c"/>${finite(share) ? svg`<circle class="upo" cx="60" cy="60" r="50" stroke=${feed} pathLength="100" stroke-dasharray="${Math.max(0, Math.min(100, share))} 100" transform="rotate(-90 60 60)"/>` : nothing}</svg><span><b>${use}${unit ? html`<u>${unit}</u>` : nothing}</b>${finite(share) && finite(nominal) ? html`<small>${t("loadOf", { p: nf(share, 0), w: nf(nominal, 0) })}</small>` : nothing}</span>`,
          )}
          ${x.output_voltage ? tap("hxq", x.output_voltage, html`<span>${t("voltage")}</span><em>${c.ok(x.output_voltage) ? c.val(x.output_voltage, 0).join(" ") : "–"}</em>`, "--up:4;--down:10") : html`<span></span>`}
        </div>`,
    };
  });
}
