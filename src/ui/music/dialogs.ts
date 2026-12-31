/**
 * The Music page's messages and questions over it: the snackbar, a question to confirm, and an
 * action sheet.
 *
 * @packageDocumentation
 */

import { html, render } from "lit";
import { or } from "../../core/values.ts";
import { icon as ic, type MusicIcon } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { t } from "../../core/i18n.ts";

/** An option of an action sheet: its key, its name and its icon. */
export interface MenuOption {
  readonly k: string;
  readonly n: string;
  readonly i: MusicIcon;
}

/**
 * Renders a template into a box of its own, without lit's markers, for a part drawn once and
 * moved into place.
 */
export function drawn(template: unknown): HTMLDivElement {
  const box = document.createElement("div");
  render(template, box);
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_COMMENT);
  const marks: Node[] = [];
  while (walker.nextNode()) marks.push(walker.currentNode);
  for (const m of marks) m.parentNode?.removeChild(m);
  return box;
}

/** Shows a message at the bottom for `ms`, with an action when `action` names one. */
export function snack(
  page: MusicPage,
  message: string,
  action: string,
  fn: (() => void) | null,
  ms = 8000,
): void {
  const s = page.$("#snack");
  const b = page.$("#snack button");
  clearTimeout(page.snT);
  page.$("#snack span").textContent = message;
  b.textContent = action;
  b.hidden = !action;
  b.onclick = () => {
    s.hidden = true;
    fn?.();
  };
  s.hidden = false;
  page.snT = setTimeout(() => {
    s.hidden = true;
  }, ms);
}

/** Asks a question over the page: resolves to true for `ok`, false for `cancel` or a tap beside it. */
export function dialog(
  page: MusicPage,
  {
    title,
    text: body,
    ok,
    cancel = t("cancel"),
    sub,
  }: {
    title: string;
    text?: string;
    ok: string;
    cancel?: string;
    sub?: string;
  },
): Promise<boolean> {
  const sc = page.$("#scrim");
  return new Promise((res) => {
    sc.replaceChildren(
      ...drawn(html`<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlt" aria-describedby="dld"><h2 id="dlt">${title}</h2>${sub ? html`<span class="dsub">${sub}</span>` : ""}${body ? html`<p id="dld">${body}</p>` : ""}
      <div class="acts"><button type="button" class="dbtn" data-r="0">${cancel}</button><button type="button" class="dbtn pri" data-r="1">${ok}</button></div></div>`)
        .childNodes,
    );
    sc.hidden = false;
    const done = (v: boolean): void => {
      sc.hidden = true;
      sc.replaceChildren();
      sc.onclick = null;
      res(v);
    };
    sc.onclick = (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-r]") : null;
      if (b) done(b.dataset.r === "1");
      else if (e.target === sc) done(false);
    };
    sc.querySelector<HTMLElement>(".pri")?.focus();
  });
}

/** An action sheet: resolves to the chosen option's key, or null. */
export function menu(
  page: MusicPage,
  title: string,
  sub: string,
  opts: readonly MenuOption[],
): Promise<string | null> {
  const sc = page.$("#scrim");
  return new Promise((res) => {
    sc.replaceChildren(
      ...drawn(html`<div class="dlg msheet" role="dialog" aria-modal="true" aria-labelledby="dlt"><h2 id="dlt">${title}</h2>${sub ? html`<span class="dsub">${sub}</span>` : ""}
      ${opts.map((o) => html`<button type="button" class="mopt" data-r="${o.k}">${ic(o.i, 24)}<span>${o.n}</span></button>`)}<div class="acts"><button type="button" class="dbtn" data-r="">${t("cancel")}</button></div></div>`)
        .childNodes,
    );
    sc.hidden = false;
    const done = (v: string | null | undefined): void => {
      sc.hidden = true;
      sc.replaceChildren();
      sc.onclick = null;
      res(or(v, null));
    };
    sc.onclick = (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-r]") : null;
      if (b) done(b.dataset.r);
      else if (e.target === sc) done(null);
    };
    sc.querySelector<HTMLElement>(".mopt")?.focus();
  });
}
