/**
 * What the heroes drawn as a scheme of pipes or cables share: the bars of its faults over it, the
 * frame it is drawn in, what flows in it, and the readings in tiles under it.
 *
 * @packageDocumentation
 */

import { html, nothing, render, svg, type TemplateResult } from "lit";
import { or } from "../../core/values.ts";
import { convert } from "../../model/units.ts";
import type { Fault, SchemeHero, SchemeReading } from "../../config/windows.ts";
import { sinceText } from "../../model/markers.ts";
import { CHEV, newId, pic, ruleHolds, type Ctx, type Draw } from "./kit.ts";

/** The colour of what stands still, and where nothing is known of the unit. */
export const STILL = "#4a5563";
export const UNKNOWN = "#3a4552";

/** The drawing's width until it is laid out, and the least its parts stand clear of each other in. */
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
   * entity it does nothing. `label` is what it is read out as, where its words do not say it.
   */
  readonly tap: (
    cls: string,
    id: string | undefined,
    inner: unknown,
    style?: string,
    run?: () => void,
    label?: string,
  ) => TemplateResult;
  /** The start of the ids of the drawing's own parts. */
  readonly uid: string;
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

/** Whether a hero this wide is on the smallest phones, where words need more of its room. */
export const isSmall = (width: number): boolean => width > 0 && width < 335;

/** What is wrong with a unit now. */
export interface Faults {
  /** Whether anything of the unit can be read. */
  readonly known: boolean;
  readonly now: readonly Fault[];
  /** The fault that marks an entity; the worst of several. */
  readonly of: (id: string | undefined) => Fault | undefined;
}

/**
 * The faults that hold now.
 *
 * @param ids - The entities of the picture: while none of them can be read, nothing is known and
 * there is no fault.
 */
export function faultsNow(c: Ctx, x: SchemeHero, ids: readonly (string | undefined)[]): Faults {
  const known = ids.some(c.ok);
  const now = known
    ? x.faults.filter(
        // what cannot be read is no fault, unless the YAML names that state
        (f) => (c.ok(f.entity) || !f.entity || f.rule.state != null) && ruleHolds(c, f.rule),
      )
    : [];
  const marks = new Map<string, Fault>();
  for (const f of [...now].sort((a, b) => Number(a.critical) - Number(b.critical)))
    for (const id of f.marks) marks.set(id, f);
  return { known, now, of: (id) => marks.get(String(id)) };
}

/** A reading's number and unit, in the unit the YAML asks for where the entity's own can be. */
function reading(c: Ctx, r: SchemeReading): [string, string] {
  const v = r.unit
    ? convert(c.num(r.entity), c.st(r.entity)?.attributes.unit_of_measurement, r.unit)
    : NaN;
  if (!r.unit || !Number.isFinite(v)) return c.val(r.entity, r.precision);
  // three digits say enough of a value made smaller
  const size = Math.abs(v);
  return [c.nf(v, r.precision ?? (size >= 100 ? 0 : size >= 10 ? 1 : 2)), r.unit];
}

/** Whether words are wider than their place, also by less than the whole pixel an element counts in. */
function isCut(e: HTMLElement): boolean {
  const words = document.createRange();
  words.selectNodeContents(e);
  return (
    e.scrollWidth > e.clientWidth ||
    words.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.1
  );
}

/**
 * Makes words that are wider than their place smaller, down to 10 px, so that none is cut; a
 * name that would have to be smaller takes two lines, and a word too long for one is broken.
 * Measuring is slow, so only words whose place or neighbours have changed are measured.
 *
 * @param seen - What each was measured with; filled in here.
 */
function fit(root: ParentNode, width: number, seen: WeakMap<Element, string>): void {
  for (const e of root.querySelectorAll<HTMLElement>(
    ".hxn span, .hxs span, .hxq > span, .hxi b, .fhn > span, .fhs span, .wsv span, .wsv b, small",
  )) {
    const key = `${String(width)}|${String(e.parentElement?.textContent)}`;
    if (seen.get(e) === key) continue;
    seen.set(e, key);
    e.style.fontSize = "";
    e.style.whiteSpace = "";
    e.style.overflowWrap = "";
    e.style.lineHeight = "";
    if (!isCut(e)) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    // letters do not shrink evenly with their size: only what is drawn says if they fit
    let to = Math.floor(((size * e.clientWidth) / e.scrollWidth) * 10) / 10;
    do {
      e.style.fontSize = `${String(Math.max(10, to))}px`;
      to -= 0.5;
    } while (to > 9.5 && isCut(e));
    if (!e.matches(".hxt small, .fhn > span, .say span") || !isCut(e)) continue;
    e.style.whiteSpace = "normal";
    // a tile under the drawing grows with its words, as do those of the smallest phones
    if (e.matches(".hxt small, .small .say span")) e.style.fontSize = "";
    else e.style.lineHeight = "1.1";
    if (!isCut(e)) continue;
    e.style.fontSize = "10px";
    e.style.overflowWrap = "anywhere";
  }
}

/**
 * Builds a scheme in its element, and returns what draws it on every update. Its elements are
 * kept and only what changed is set, so that a tap never loses what it is on. It is drawn again
 * when its width changes.
 *
 * @param ids - The entities of the picture: while none of them can be read, nothing is known and
 * no fault is shown.
 * @param least - The narrowest the drawing is made; in less room it is made smaller as a whole.
 */
export function scheme(
  c: Ctx,
  el: HTMLElement,
  x: SchemeHero,
  ids: readonly (string | undefined)[],
  picture: (v: SchemeView) => SchemePicture,
  least = WIDTH,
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

  const uid = newId();
  let seen = new WeakMap<Element, string>();
  const draw = (): void => {
    const { known, now: faults, of: fault } = faultsNow(c, x, ids);
    const level = (f: Fault): string => (f.critical ? "hxcrit" : "hxwarn");
    const mark = (id: string | undefined): string => {
      const f = fault(id);
      return f ? level(f) : "";
    };
    const tap: SchemeView["tap"] = (cls, id, inner, style = "", run, label) =>
      html`<button type="button" class="${cls} ${mark(id)}" style=${style} aria-label=${label ?? nothing} ?disabled=${!id} @click=${() => {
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

    const room = or(el.clientWidth, WIDTH);
    const drawn = Math.max(room, least);
    const p = picture({ width: drawn, known, mark, fault, tap, uid });
    render(p.above ?? nothing, above);
    render(p.drawing, hero);
    hero.classList.toggle("bare", !!p.bare);
    tiles.classList.toggle("small", isSmall(room));
    hero.style.setProperty("zoom", drawn > room ? String(room / drawn) : "");
    hero.style.height = `${String(p.height)}px`;

    render(
      x.readings.map((r) => {
        const f = fault(r.entity);
        const named = r.states.get(String(c.st(r.entity)?.state));
        const value = !c.ok(r.entity)
          ? "–"
          : // a value and its unit never stand on two lines
            (named ?? reading(c, r).filter(Boolean).join("\u00a0"));
        const icon = or(f?.marks_icon, or(r.icon, card.icons.of("reading")));
        return tap(
          "hxi",
          r.entity,
          html`${pic(icon)}<span><small>${or(r.label, c.label({ entity: r.entity }))}</small><b>${value}${f?.marks_text ? html`<em>${f.marks_text}</em>` : nothing}</b></span>`,
        );
      }),
      tiles,
    );
    fit(el, room, seen);
  };
  let width = 0;
  const sized = new ResizeObserver(() => {
    if (!hero.isConnected) {
      sized.disconnect();
      return;
    }
    // hidden: there is nothing to lay out
    if (!el.clientWidth || el.clientWidth === width) return;
    width = el.clientWidth;
    draw();
    // the words have another width once their font has loaded
    if ("fonts" in document)
      void document.fonts.ready.then(() => {
        seen = new WeakMap();
        fit(el, width, seen);
      });
  });
  sized.observe(el);
  return draw;
}
