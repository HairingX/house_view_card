/**
 * A floor heating drawn as its manifold: one pipe down the middle, a branch to each room, and the
 * pipe running round each room that heats.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { num as number, or, type Yaml } from "../../core/values.ts";
import type { FloorHeatingHero, FloorRoom } from "../../config/windows.ts";
import { holdsNow } from "../../model/heat.ts";
import { openClimate, pic, type Ctx, type Draw } from "./kit.ts";
import { pipe, scheme, STILL, UNKNOWN } from "./scheme.ts";
import { t } from "../../core/i18n.ts";

const HOT = "#f2a04c";
const SECONDS = 1.5;
/** The space between two rows, and how round a room's corners are. */
const GAP = 6;
const ROUND = 12;

const heats = (c: Ctx, r: FloorRoom): boolean =>
  c.ok(r.entity) && holdsNow(r.heating, c.st(r.heating.entity));

/** How many rooms heat, as the words and level of a status line; none while no room is known. */
export function roomsHeating(c: Ctx, x: FloorHeatingHero): readonly Yaml[] {
  if (!x.rooms.some((r) => c.ok(r.entity))) return [];
  const n = x.rooms.filter((r) => heats(c, r)).length;
  return [
    n
      ? { default: t("roomsHeatingOf", { n, of: x.rooms.length }), level: "ok" }
      : { default: t("roomsWarm"), level: "info" },
  ];
}

/** The pipe round a room, from the middle of the side its branch comes in at. */
function loop(x: number, y: number, w: number, h: number, left: boolean): string {
  const s = left ? 1 : -1;
  const from = left ? x : x + w;
  const to = left ? x + w : x;
  const turn = (dx: number, dy: number): string =>
    `a${String(ROUND)} ${String(ROUND)} 0 0 ${left ? "1" : "0"} ${String(dx)} ${String(dy)}`;
  return [
    `M${String(from)} ${String(y + h / 2)}V${String(y + ROUND)}`,
    turn(s * ROUND, -ROUND),
    `H${String(to - s * ROUND)}`,
    turn(s * ROUND, ROUND),
    `V${String(y + h - ROUND)}`,
    turn(-s * ROUND, ROUND),
    `H${String(from + s * ROUND)}`,
    turn(-s * ROUND, -ROUND),
    "Z",
  ].join("");
}

/** Builds the floor heating in its element, and returns what draws it on every update. */
export function floorHeating(c: Ctx, el: HTMLElement, x: FloorHeatingHero): Draw {
  const { num, nf } = c;
  const ic = c.card.icons.of.bind(c.card.icons);
  const water = x.water;
  const ids = [water?.temperature, ...x.rooms.map((r) => r.entity)];
  const rows = Math.ceil((x.rooms.length + (water ? 1 : 0)) / 2);
  // down the left side, then down the right, in the order of the YAML
  const first = water ? 1 : 0;
  const places = x.rooms.map((r, i) => {
    const n = i + first;
    return { r, right: n >= rows, row: n % rows };
  });

  return scheme(c, el, x, ids, ({ width, known, fault, tap }) => {
    const wide = width > 430;
    const size = wide ? 58 : 54;
    const mid = wide ? 56 : 26;
    const w = (width - mid) / 2;
    const cx = width / 2;
    const at = (row: number): number => row * (size + GAP);
    const y = (row: number): number => at(row) + size / 2;
    const still = known ? STILL : UNKNOWN;
    const deg = (v: number): string => (Number.isFinite(v) ? `${nf(v, 1)}°` : "–");
    const now = places.map((p) => ({
      ...p,
      on: heats(c, p.r) && !fault(p.r.entity)?.critical,
    }));
    const hot = now.filter((p) => p.on);

    const branch = (p: { right: boolean; row: number }): string =>
      `M${String(cx)} ${String(y(p.row))}H${String(p.right ? cx + mid / 2 + 2 : cx - mid / 2 - 2)}`;
    const start = water
      ? `M${String(cx - mid / 2 - 2)} ${String(y(0))}H${String(cx)}`
      : `M${String(cx)} 0`;
    const trunk = (row: number): string => `${start}V${String(y(row))}`;

    const room = ({ r, right, row, on }: (typeof now)[number]): TemplateResult => {
      const f = fault(r.entity);
      const a = (c.ok(r.entity) ? c.st(r.entity)?.attributes : null) ?? {};
      const held = !f && !!r.held_back && holdsNow(r.held_back, c.st(r.held_back.entity));
      const why = r.reason ? x.reasons.get(String(c.st(r.reason)?.state)) : undefined;
      const say = f?.marks_text
        ? {
            icon: or(f.marks_icon, ic(f.critical ? "fault_critical" : "fault")),
            text: f.marks_text,
          }
        : held
          ? { icon: ic("held_back"), text: why ?? t("waitingHeat") }
          : null;
      const air = f?.critical ? NaN : (number(a.current_temperature) ?? NaN);
      return tap(
        `fhr ${wide ? "wide" : ""} ${on ? "on" : ""} ${held ? "wait" : ""} ${c.ok(r.entity) ? "" : "no"}`,
        r.entity,
        html`<div class="fhn">${pic(or(r.icon, ic("heating")))}<span>${c.label(r)}</span><b>${deg(air)}</b></div>
          ${say ? html`<div class="fhs say">${pic(say.icon)}<span>${say.text}</span></div>` : html`<div class="fhs"><span>${t("heatTarget")} <em>${deg(number(a.temperature) ?? NaN)}</em></span>${r.floor ? html`<span>${t("floor")} <em>${deg(num(r.floor))}</em></span>` : nothing}</div>`}`,
        `top:${String(at(row))}px;${right ? "right" : "left"}:0;width:${String(w)}px;height:${String(size)}px`,
        () => {
          openClimate(c, r.entity);
        },
      );
    };

    return {
      bare: true,
      height: Math.max(0, rows * (size + GAP) - GAP),
      drawing: html`<svg class="fh" viewBox="0 0 ${width} ${at(rows)}" width=${width} height=${at(rows)} role="img" aria-label=${t("waterToFloors")}>
          ${rows ? pipe(trunk(rows - 1), still, null) : nothing}
          ${now.filter((p) => !p.on).map((p) => pipe(branch(p), still, null))}
          ${hot.length ? pipe(trunk(Math.max(...hot.map((p) => p.row))), HOT, SECONDS) : nothing}
          ${hot.map((p) => pipe(branch(p), HOT, SECONDS))}
        </svg>
        ${
          water
            ? tap(
                `fhr w ${wide ? "wide" : ""} ${hot.length ? "hot" : ""} ${known ? "" : "no"}`,
                water.temperature,
                html`<div class="fhn">${pic(or(water.icon, ic("water_out")))}<span>${water.label}</span><b>${deg(num(water.temperature))}</b></div>
                  <div class="fhs">${water.target ? html`<span>${t("heatTarget")} <em>${deg(num(water.target))}</em></span>` : nothing}${water.pump ? html`<span>${t("pump")} <em>${c.ok(water.pump) ? t(c.on(water.pump) ? "runningLower" : "stoppedLower") : "–"}</em></span>` : nothing}</div>`,
                `top:0;left:0;width:${String(w)}px;height:${String(size)}px`,
              )
            : nothing
        }
        ${now.map(room)}
        <svg class="fh top" viewBox="0 0 ${width} ${at(rows)}" width=${width} height=${at(rows)} aria-hidden="true">${hot.map(
          (p) => {
            const d = loop(
              p.right ? cx + mid / 2 + 1.5 : 1.5,
              at(p.row) + 1.5,
              w - 3,
              size - 3,
              p.right,
            );
            return svg`<path class="fhl" d=${d} stroke=${HOT}/><path class="hxr" style="--s:${SECONDS}s" d=${d}/>`;
          },
        )}</svg>`,
    };
  });
}
