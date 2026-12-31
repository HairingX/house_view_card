/**
 * Drawing with lit where the card draws a part whole: the part is made anew from its template,
 * as setting its HTML would make it, so that what holds on to its elements finds them at once.
 *
 * @packageDocumentation
 */

import { render } from "lit";

/** The nodes a template makes, not yet placed. */
export function nodes(template: unknown): DocumentFragment {
  const fragment = document.createDocumentFragment();
  render(template, fragment);
  return fragment;
}

/** Replaces what the element holds with what the template makes. */
export function paint(el: Element | DocumentFragment, template: unknown): void {
  el.replaceChildren(nodes(template));
}

/** Adds what the template makes at the end of the element. */
export function add(el: Element, template: unknown): void {
  el.append(nodes(template));
}
