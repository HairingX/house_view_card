/**
 * A water softener drawn with its water: hard in at the top, through its columns, and soft out at
 * the bottom, with the salt that regenerates them between.
 *
 * @packageDocumentation
 */

import { html, nothing, svg, type TemplateResult } from "lit";
import { or } from "../../core/values.ts";
import type { SoftenerColumn, WaterSoftenerHero } from "../../config/windows.ts";
import { litresPerHour } from "../../model/heat-exchanger.ts";
import { convert } from "../../model/units.ts";
import { dayText } from "../../model/windows.ts";
import { isEnt, type Ctx, type Draw } from "./kit.ts";
import { pipe, scheme, STILL, UNKNOWN } from "./scheme.ts";
import { t } from "../../core/i18n.ts";

const finite = Number.isFinite;

const HARD = "#8fa3bd";
const SOFT = "#4db4ff";
const SALT = "#f2b45c";
const SECONDS = 1.3;
const HEIGHT = 318;
/** The pipes in and out, and the columns' top and bottom. */
const IN = 70;
const OUT = 252;
const TOP = 88;
const BOTTOM = 234;
/** A column's bubbles and the salt's grains. */
const BUBBLES = Array.from({ length: 12 }, (_, i) => i);
const GRAINS = Array.from({ length: 70 }, (_, i) => i);

/** Builds the softener in its element, and returns what draws it on every update. */
export function waterSoftener(c: Ctx, el: HTMLElement, x: WaterSoftenerHero): Draw {
  const { num, nf, st } = c;
  const ic = c.card.icons.of.bind(c.card.icons);
  const ids = [x.hardness_in, x.hardness_out, x.flow, x.salt, ...x.columns.map((k) => k.remaining)];
  const clock = (ms: number): string =>
    new Date(ms).toLocaleTimeString(c.L(), {
      hour: "2-digit",
      minute: "2-digit",
      hour12: c.hour12(),
    });

  return scheme(c, el, x, ids, ({ width, known, mark, fault, tap, uid }) => {
    const wide = width > 430;
    const cw = wide ? 126 : 92;
    const sw = wide ? 126 : 96;
    const gap = (width - x.columns.length * cw - sw) / (x.columns.length + 2);
    const salt = x.columns.length ? gap * 2 + cw : gap;
    const still = known ? STILL : UNKNOWN;
    const off = known ? "" : "no";
    const flow = litresPerHour(num(x.flow), st(x.flow)?.attributes.unit_of_measurement);
    const runs = num(x.flow) > 0;
    const unit = (id: unknown): unknown => st(id)?.attributes.unit_of_measurement;
    /** What a column holds when full, in the unit of what is left in it. */
    const full = (id: string | undefined): number =>
      isEnt(x.full) ? convert(num(x.full), unit(x.full), unit(id)) : Number(x.full);
    const height = BOTTOM - TOP;

    const columns = x.columns.map((k, i) => {
      const left = i ? gap * 3 + cw + sw : gap;
      const busy = known && c.known(k.regenerating_if) === true;
      return { k, i, left, mid: left + cw / 2, busy, water: runs && !busy };
    });
    // the water that moves lies over the water that stands
    const order = [...columns].sort((a, b) => Number(a.water) - Number(b.water));
    const edge = (id: string | undefined, dflt: string): string => {
      const m = mark(id);
      return m === "hxcrit" ? "#ff5a4f" : m ? "#ffcf5c" : dflt;
    };

    const vessel = (k: (typeof columns)[number]): TemplateResult => {
      const left = num(k.k.remaining);
      const fill =
        finite(left) && full(k.k.remaining) > 0
          ? Math.max(0, Math.min(1, left / full(k.k.remaining)))
          : 0;
      const h = fill * (height - 10);
      const line = edge(k.k.remaining, k.busy ? SALT : "#ffffff40");
      return svg`<clipPath id="${uid}-${k.i}"><rect x=${k.left + 5} y=${TOP + 5} width=${cw - 10} height=${height - 10} rx="13"/></clipPath>
        <rect x=${k.left} y=${TOP} width=${cw} height=${height} rx="18" fill="#18212c" stroke=${line} stroke-width=${line === "#ffffff40" ? 1 : 2}/>
        <g clip-path="url(#${uid}-${k.i})"><rect class="wsf" x=${k.left} y=${BOTTOM - 5 - h} width=${cw} height=${h} fill="#1b5c92"/>${
          k.busy
            ? svg`<g class="wsg">${BUBBLES.map((i) => svg`<circle cx=${k.left + 14 + ((i * 29) % (cw - 28))} cy=${BOTTOM - 8} r=${2 + (i % 3)} style="--s:${2.4 + (i % 4) * 0.5}s;--d:${-i * 0.37}s"/>`)}</g>`
            : nothing
        }</g>`;
    };

    const level = num(x.salt);
    const grains = (finite(level) ? Math.max(0, Math.min(100, level)) / 100 : 0) * (height - 34);
    const rim = edge(x.salt, "#ffffff40");
    const box = svg`<path d="M${salt + 3} ${TOP + 14}H${salt + sw - 3}V${BOTTOM - 10}a10 10 0 0 1 -10 10H${salt + 13}a10 10 0 0 1 -10 -10Z" fill="#18212c" stroke=${rim} stroke-width=${rim === "#ffffff40" ? 1 : 2}/>
      <rect x=${salt - 2} y=${TOP + 4} width=${sw + 4} height="11" rx="5" fill="#2c3846" stroke="#ffffff33"/>
      <clipPath id="${uid}-s"><path d="M${salt + 8} ${TOP + 20}H${salt + sw - 8}V${BOTTOM - 11}a6 6 0 0 1 -6 6H${salt + 14}a6 6 0 0 1 -6 -6Z"/></clipPath>
      <g clip-path="url(#${uid}-s)"><rect x=${salt} y=${BOTTOM - 5 - grains} width=${sw} height=${grains} fill="#77838f" opacity=".5"/>${
        grains
          ? GRAINS.map(
              (i) =>
                svg`<rect x=${salt + 10 + ((i * 37) % (sw - 20))} y=${BOTTOM - 9 - ((i * 23) % Math.max(1, grains - 6))} width="5" height="4" rx="1.5" fill="#fff" opacity=${0.12 + (i % 4) * 0.05}/>`,
            )
          : nothing
      }</g>`;

    const words = ({ k, left, busy }: (typeof columns)[number]): TemplateResult => {
      const since = Date.parse(String(st(k.remaining)?.last_changed));
      return tap(
        `wsv ${off || (busy ? "no" : "")}`,
        k.remaining,
        html`<strong>${k.name}</strong>${busy ? html`<span class="y">${t("regenerating")}</span>${finite(since) ? html`<span>${t("since", { when: clock(since) })}</span>` : nothing}` : rest(k)}`,
        `left:${String(left)}px;top:${String(TOP)}px;width:${String(cw)}px;height:${String(height)}px`,
      );
    };
    const rest = (k: SoftenerColumn): TemplateResult => {
      const v = num(k.remaining);
      const f = fault(k.remaining);
      return html`<b>${finite(v) ? html`${nf(v, 0)}<u>${unit(k.remaining) ?? "L"}</u>` : "–"}</b>${finite(v) || f?.marks_text ? html`<span class="s">${or(f?.marks_text, t("litresLeft"))}</span>` : nothing}${k.regenerated && c.ok(k.regenerated) ? html`<span class="e">${t("regenerated")}</span><span>${dayText(st(k.regenerated)?.state, Date.now(), c.L(), c.hour12())}</span>` : nothing}`;
    };
    const days = num(x.salt_days);
    const hardness = (id: string | undefined): unknown => {
      const [v, u] = c.val(id, 0);
      const unit = x.hardness_unit ?? u;
      return c.ok(id) ? html`${v}${unit ? html`<u>${unit}</u>` : nothing}` : "–";
    };
    const flowText = (): unknown => {
      if (finite(flow)) return html`${nf(flow, 0)}<u>${t("litresAnHour")}</u>`;
      const [v, u] = c.val(x.flow);
      return c.ok(x.flow) ? html`${v}${u ? html`<u>${u}</u>` : nothing}` : "–";
    };
    const by = BOTTOM - 22;

    return {
      height: HEIGHT,
      drawing: html`<svg class="ws" viewBox="0 0 ${width} ${HEIGHT}" width=${width} height=${HEIGHT} role="img" aria-label=${t("waterThroughUnit")}>
          ${order.map(({ mid, water }) => pipe(`M0 ${String(IN)}H${String(mid)}V${String(TOP + 4)}`, water ? HARD : still, water ? SECONDS : null))}
          ${order.map(({ mid, water }) => pipe(`M${String(mid)} ${String(BOTTOM - 4)}V${String(OUT)}H${String(width)}`, water ? SOFT : still, water ? SECONDS : null))}
          ${columns.map(({ i, left, busy }) => pipe(i ? `M${String(salt + sw - 4)} ${String(by)}H${String(left + 4)}` : `M${String(salt + 4)} ${String(by)}H${String(left + cw - 4)}`, busy ? SALT : still, busy ? SECONDS : null))}
          ${columns.map(vessel)}${x.salt ? box : nothing}
        </svg>
        ${x.hardness_in ? tap(`wsl ${off}`, x.hardness_in, html`<ha-icon icon=${ic("water_in")}></ha-icon><span><small>${t("hardnessIn")}</small><b>${hardness(x.hardness_in)}</b></span>`, "left:12px;top:12px") : nothing}
        ${x.flow ? tap(`wsl ${runs ? "" : "no"}`, x.flow, html`<ha-icon icon=${ic("water_flow")}></ha-icon><span><small>${t(!c.ok(x.flow) ? "waterNow" : runs ? "waterRuns" : "waterStill")}</small><b>${flowText()}</b></span>`, "left:12px;bottom:12px") : nothing}
        ${x.hardness_out ? tap(`wsl r ${off}`, x.hardness_out, html`<span><small>${t("hardnessOut")}</small><b>${hardness(x.hardness_out)}</b></span><ha-icon icon=${ic("water_house")}></ha-icon>`, "right:12px;bottom:12px") : nothing}
        ${columns.map(words)}
        ${
          x.salt
            ? tap(
                `wsv salt ${off}`,
                x.salt,
                html`<strong>${t("salt")}</strong><b>${finite(level) ? html`${nf(level, 0)}<u>%</u>` : "–"}</b>${level === 0 ? html`<span>${t("saltUsedUp")}</span>` : finite(days) && finite(level) ? html`<span>${t("saltLasts")}</span><span>${t("daysOf", { n: nf(days, 0) })}</span>` : nothing}`,
                `left:${String(salt)}px;top:${String(TOP + 12)}px;width:${String(sw)}px;height:${String(height - 12)}px`,
              )
            : nothing
        }`,
    };
  });
}
