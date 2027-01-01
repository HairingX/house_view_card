/**
 * What the heroes drawn as a scheme of pipes or cables share: the bars of its faults over it, the
 * frame it is drawn in, what flows in it, and the readings in tiles under it.
 *
 * @packageDocumentation
 */

import { html, nothing, render, svg, type TemplateResult } from "lit";
import { or } from "../../core/values.ts";
import type { Fault, SchemeHero } from "../../config/windows.ts";
import { sinceText } from "../../model/markers.ts";
import { CHEV, pic, ruleHolds, type Ctx, type Draw } from "./kit.ts";

/** The colour of what stands still, and where nothing is known of the unit. */
export const STILL = "#4a5563";
export const UNKNOWN = "#3a4552";

/** The drawing's width until it is laid out. */
const WIDTH = 344;

/** What a picture is drawn with. */
export interface SchemeView {
  /** The drawing's width, in pixels. */
  readonly width: number;
  /** Whether anything of the unit can be read. */
  readonly known: boolean;
  /** The class of an entity a fault marks: `hxcrit`, `hxwarn`, or none. */
  readonly mark: (id: string | undefined) => string;
  /** The fault that marks an entity; the worst of several. */
  readonly fault: (id: string | undefined) => Fault | undefined;
  /**
   * A button that opens an entity, or does what `run` does, in the colour of its mark; without an
   * entity it does nothing.
   */
  readonly tap: (
    cls: string,
    id: string | undefined,
    inner: unknown,
    style?: string,
    run?: () => void,
  ) => TemplateResult;
}

/** A picture drawn: what stands over the frame, what is in it, and its height in pixels. */
export interface SchemePicture {
  readonly above?: TemplateResult;
  readonly drawing: TemplateResult;
  readonly height: number;
  /** It is drawn without a frame round it. */
  readonly bare?: boolean;
}

/**
 * A pipe or cable, with marks moving along it towards the end of its path.
 *
 * @param seconds - How long the marks take from one to the next; null where nothing flows.
 */
export function pipe(d: string, color: string, seconds: number | null): TemplateResult {
  return svg`<path class="hxo" d=${d}/><path class="hxp" d=${d} stroke=${color}/>${
    seconds === null ? nothing : svg`<path class="hxr" style="--s:${seconds}s" d=${d}/>`
  }`;
}

/**
 * Makes words that are wider than their place smaller, down to 10 px, so that none is cut; a
 * reading's name that would have to be smaller takes two lines.
 */
function fit(root: ParentNode): void {
  for (const e of root.querySelectorAll<HTMLElement>(
    ".hxn span, .hxs span, .hxq > span, .hxi b, .fhn > span, .fhs span, .wsv span, .wsv b, small",
  )) {
    e.style.fontSize = "";
    e.style.whiteSpace = "";
    if (e.scrollWidth <= e.clientWidth) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    e.style.fontSize = `${String(Math.max(10, Math.floor(((size * e.clientWidth) / e.scrollWidth) * 10) / 10))}px`;
    // letters do not shrink evenly with their size: only what is drawn says if they fit
    if (e.matches(".hxt small") && e.scrollWidth > e.clientWidth) {
      e.style.fontSize = "";
      e.style.whiteSpace = "normal";
    }
  }
}

/**
 * Builds a scheme in its element, and returns what draws it on every update. Its elements are
 * kept and only what changed is set, so that a tap never loses what it is on. It is drawn again
 * when its width changes.
 *
 * @param ids - The entities of the picture: while none of them can be read, nothing is known and
 * no fault is shown.
 */
export function scheme(
  c: Ctx,
  el: HTMLElement,
  x: SchemeHero,
  ids: readonly (string | undefined)[],
  picture: (v: SchemeView) => SchemePicture,
): Draw {
  const { card } = c;
  const part = (cls: string): HTMLElement => {
    const e = document.createElement("div");
    e.className = cls;
    el.append(e);
    return e;
  };
  const bars = part("hxf");
  const above = part("hxa");
  const hero = part("hx");
  const tiles = part("hxt");
  // up to three stand in one row, also on a phone
  if (x.readings.length <= 3) tiles.style.setProperty("--n", String(x.readings.length));

  const draw = (): void => {
    const known = ids.some(c.ok);
    const faults = known
      ? x.faults.filter(
          // what cannot be read is no fault, unless the YAML names that state
          (f) => (c.ok(f.entity) || !f.entity || f.rule.state != null) && ruleHolds(c, f.rule),
        )
      : [];
    const marks = new Map<string, Fault>();
    for (const f of [...faults].sort((a, b) => Number(a.critical) - Number(b.critical)))
      for (const id of f.marks) marks.set(id, f);
    const level = (f: Fault): string => (f.critical ? "hxcrit" : "hxwarn");
    const fault = (id: string | undefined): Fault | undefined => marks.get(String(id));
    const mark = (id: string | undefined): string => {
      const f = fault(id);
      return f ? level(f) : "";
    };
    const tap: SchemeView["tap"] = (cls, id, inner, style = "", run) =>
      html`<button type="button" class="${cls} ${mark(id)}" style=${style} ?disabled=${!id} @click=${() => {
        if (run) run();
        else card._moreInfo(id);
      }}>${inner}</button>`;

    render(
      faults.map((f) => {
        const s = f.entity ? c.st(f.entity) : undefined;
        const value = f.value && c.ok(f.value) ? c.fmt(f.value) : "";
        const what = [f.detail, value].filter(Boolean).join(" ");
        const detail = [what, sinceText(s, c.h().locale, Date.now())].filter(Boolean).join(" · ");
        const icon = card.icons.of(f.critical ? "fault_critical" : "fault");
        return html`<button type="button" class="hxw ${level(f)}" ?disabled=${!f.entity} @click=${() => {
          card._moreInfo(f.entity);
        }}><ha-icon icon=${icon}></ha-icon><span><b>${f.text}</b>${detail ? html`<small>${detail}</small>` : nothing}</span>${f.entity ? CHEV : nothing}</button>`;
      }),
      bars,
    );

    const p = picture({ width: or(hero.clientWidth, WIDTH), known, mark, fault, tap });
    render(p.above ?? nothing, above);
    render(p.drawing, hero);
    hero.classList.toggle("bare", !!p.bare);
    hero.style.height = `${String(p.height)}px`;

    render(
      x.readings.map((r) => {
        const f = fault(r.entity);
        const named = r.states.get(String(c.st(r.entity)?.state));
        const value = !c.ok(r.entity)
          ? "–"
          : (named ?? c.val(r.entity, r.precision).filter(Boolean).join(" "));
        const icon = or(f?.marks_icon, or(r.icon, card.icons.of("reading")));
        return tap(
          "hxi",
          r.entity,
          html`${pic(icon)}<span><small>${or(r.label, c.label({ entity: r.entity }))}</small><b>${value}${f?.marks_text ? html`<em>${f.marks_text}</em>` : nothing}</b></span>`,
        );
      }),
      tiles,
    );
    fit(el);
  };
  let width = 0;
  new ResizeObserver(() => {
    if (hero.clientWidth === width) return;
    width = hero.clientWidth;
    draw();
  }).observe(hero);
  return draw;
}
