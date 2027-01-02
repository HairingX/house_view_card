/**
 * Words in little room: made smaller, set on more lines, and broken at last, so that none is cut.
 *
 * @packageDocumentation
 */

import { asMarked, byLetter, bySyllable, SOFT } from "../../core/hyphens.ts";
import { type Ctx, type Draw } from "./kit.ts";

/** Calls back when an element is first laid out and when its width changes, while it is shown. */
export function onWidth(el: HTMLElement, f: () => void): void {
  let width = 0;
  const sized = new ResizeObserver(() => {
    if (!el.isConnected) {
      sized.disconnect();
      return;
    }
    // hidden: there is nothing to lay out
    if (!el.clientWidth || el.clientWidth === width) return;
    width = el.clientWidth;
    f();
  });
  sized.observe(el);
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

const STYLES = ["font-size", "white-space", "overflow-wrap", "line-height", "hyphens"];

/** The texts marked where they may be broken, as they were. */
type Marked = WeakMap<Text, string>;

function texts(e: Element): Text[] {
  const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  while (walk.nextNode()) out.push(walk.currentNode as Text);
  return out;
}

/** Marks words, the longest first and only as many as it takes; returns whether all have room. */
function markWords(e: HTMLElement, marked: Marked, at: (word: string) => string): boolean {
  for (const n of texts(e)) {
    const was = marked.get(n) ?? n.data;
    const long = [...new Set(was.match(/\p{L}+/gu))].sort((a, b) => b.length - a.length);
    let now = was;
    for (const w of long) {
      now = now.replaceAll(w, at(w));
      marked.set(n, was);
      if (n.data === now) continue;
      n.data = now;
      if (!isCut(e)) return true;
    }
  }
  return false;
}

/**
 * Breaks words too long for a line: where their writer marked them, else where the browser's
 * dictionary says, else by syllable. Browsers' Danish dictionaries know few compound words
 * ("Fremløb-stemperatur"), so Danish goes by syllable.
 */
function breakWords(c: Ctx, e: HTMLElement, marked: Marked): void {
  const lang = c.h().language ?? "";
  e.style.hyphens = "manual";
  if (markWords(e, marked, asMarked)) return;
  if (!lang.startsWith("da")) {
    e.lang = lang;
    e.style.hyphens = "auto";
    if (!isCut(e)) return;
    e.style.hyphens = "manual";
  }
  if (markWords(e, marked, (w) => bySyllable(w, lang)) || markWords(e, marked, byLetter)) return;
  e.style.overflowWrap = "anywhere";
}

/**
 * Returns what fits the words of an element into their place: it makes them smaller, down to
 * 10 px, and those that may wrap are set on more lines when that is not enough. A word too long
 * for a line is broken with a hyphen. Measuring is slow, so only words that have changed, or whose
 * place or neighbours have, are measured; and all again once their font has loaded.
 *
 * @param pick - The words, as a selector.
 * @param wraps - Those of them that may take more lines.
 * @param shrinks - Whether they are made smaller first.
 */
export function wordFitter(
  c: Ctx,
  el: HTMLElement,
  pick: string,
  wraps: string,
  shrinks = true,
): Draw {
  let seen = new WeakMap<Element, string>();
  const marked: Marked = new WeakMap();
  let width = -1;
  const shrink = (e: HTMLElement): void => {
    const size = parseFloat(getComputedStyle(e).fontSize);
    // letters do not shrink evenly with their size: only what is drawn says if they fit
    let to = Math.floor(((size * e.clientWidth) / e.scrollWidth) * 10) / 10;
    do {
      e.style.fontSize = `${String(Math.max(10, to))}px`;
      to -= 0.5;
    } while (to > 9.5 && isCut(e));
    if (!e.matches(wraps) || !isCut(e)) return;
    e.style.whiteSpace = "normal";
    // a tile under the drawing grows with its words, as do those of the smallest phones
    if (e.matches(".hxt small, .small .say span")) e.style.fontSize = "";
    else e.style.lineHeight = "1.1";
    if (!isCut(e)) return;
    e.style.fontSize = "10px";
    if (isCut(e)) breakWords(c, e, marked);
  };
  const fit = (): void => {
    for (const e of el.querySelectorAll<HTMLElement>(pick)) {
      const key = `${String(width)}|${String(e.parentElement?.textContent).replaceAll(SOFT, "")}`;
      if (seen.get(e) === key) continue;
      seen.set(e, key);
      for (const s of STYLES) e.style.removeProperty(s);
      for (const n of texts(e)) {
        const was = marked.get(n);
        if (was !== undefined && n.data.replaceAll(SOFT, "") === was) n.data = was;
        marked.delete(n);
      }
      // what may break a word anywhere never says that it has no room
      if (!shrinks) e.style.overflowWrap = "normal";
      if (!isCut(e)) continue;
      if (shrinks) shrink(e);
      else breakWords(c, e, marked);
    }
  };
  return () => {
    const changed = el.clientWidth !== width;
    width = el.clientWidth;
    fit();
    if (changed && "fonts" in document)
      void document.fonts.ready.then(() => {
        seen = new WeakMap();
        fit();
      });
  };
}
