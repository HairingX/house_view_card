/**
 * Finding the elements a part has just drawn.
 *
 * @packageDocumentation
 */

/**
 * The element the selector finds, of the type asked for.
 *
 * @throws Error when there is none: the part's own template always holds it.
 */
export function oneOf<T extends Element>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const el = root.querySelector(selector);
  if (!(el instanceof type)) throw new Error(`house-view-card: no ${selector}`);
  return el;
}

/**
 * The HTML element the selector finds.
 *
 * @throws Error when there is none.
 */
export function one(root: ParentNode, selector: string): HTMLElement {
  return oneOf(root, selector, HTMLElement);
}

/** Every HTML element the selector finds. */
export function all(root: ParentNode, selector: string): HTMLElement[] {
  return [...root.querySelectorAll(selector)].filter((el) => el instanceof HTMLElement);
}
