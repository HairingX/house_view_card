/**
 * The card's own drawings: chevrons, the curtain pictures and the lamp kinds.
 *
 * @packageDocumentation
 */

import { html } from "lit";

/** A chevron that points right. */
export const CHEV_R = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z"/></svg>`;

/** A chevron that points left. */
export const CHEV_L = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z"/></svg>`;

/** Three curtains: every curtain at once. */
export const SHADES_ALL = html`<svg viewBox="0 0 36 36"><g fill="none" stroke="#c9d1dc" stroke-width="1.4"><rect x="2" y="7" width="9" height="22" rx="1"/><rect x="13.5" y="7" width="9" height="22" rx="1"/><rect x="25" y="7" width="9" height="22" rx="1"/></g><g fill="#b9c1cb"><rect x="2.8" y="8" width="7.4" height="12"/><rect x="14.3" y="8" width="7.4" height="12"/><rect x="25.8" y="8" width="7.4" height="12"/></g><g fill="#c9d1dc"><rect x="1" y="4.5" width="11" height="3" rx="1"/><rect x="12.5" y="4.5" width="11" height="3" rx="1"/><rect x="24" y="4.5" width="11" height="3" rx="1"/></g></svg>`;

/** A curtain over the middle third, clear light above and below. */
export const SHADE_PRIVACY = html`<svg viewBox="0 0 28 36"><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.2"/><rect x="2.8" y="14" width="22.4" height="10.5" fill="#b9c1cb"/><g stroke="#a5aeb9" stroke-width=".8"><line x1="3" y1="17.5" x2="25" y2="17.5"/><line x1="3" y1="21" x2="25" y2="21"/></g><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="1.5" y="12.5" width="25" height="3" rx="1" fill="#c9d1dc"/><rect x="1.5" y="23.5" width="25" height="3" rx="1" fill="#c9d1dc"/></svg>`;

/** A curtain over the lowest third. */
export const SHADE_FLOOR = html`<svg viewBox="0 0 28 36"><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.2"/><rect x="2.8" y="23" width="22.4" height="11" fill="#b9c1cb"/><g stroke="#a5aeb9" stroke-width=".8"><line x1="3" y1="27" x2="25" y2="27"/><line x1="3" y1="30.5" x2="25" y2="30.5"/></g><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="1.5" y="21.5" width="25" height="3" rx="1" fill="#c9d1dc"/><rect x="1.5" y="32.5" width="25" height="3" rx="1" fill="#c9d1dc"/></svg>`;

/** A curtain drawn up. */
export const SHADE_OPEN = html`<svg viewBox="0 0 28 36"><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.6"/><rect x="2" y="5" width="24" height="2.4" rx="1" fill="#8e98a4"/></svg>`;

/** A curtain drawn down. */
export const SHADE_CLOSED = html`<svg viewBox="0 0 28 36"><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.6"/><rect x="3" y="6" width="22" height="27" fill="#b9c1cb"/><path d="M3 9h22M3 12h22M3 15h22M3 18h22M3 21h22M3 24h22M3 27h22M3 30h22" stroke="#a5aeb9" stroke-width=".9"/><rect x="2" y="31.6" width="24" height="2.4" rx="1" fill="#8e98a4"/></svg>`;

/** The pictures of the kinds of lamp, by kind. */
export const LAMP_ICONS = {
  ceiling: html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v2.5H3z"/><path d="M8 7h8l2.5 6h-13z"/><circle cx="12" cy="16.5" r="2"/></svg>`,
  lamp: html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3h10l3 8H4z"/><path d="M11 11h2v8h-2z"/><path d="M7 19h10v2H7z"/></svg>`,
  outdoor: html`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h3v18H4z"/><path d="M8 6h9l2 3v6l-2 3H8z"/><path d="M19.5 10h2v4h-2z" opacity=".7"/></svg>`,
  netatmo: html`<svg viewBox="3 2 18 20" fill="currentColor"><path fill-rule="evenodd" d="M8 4.6C8 3.7 9.8 3 12 3s4 .7 4 1.6V20c0 .6-1.8 1-4 1s-4-.4-4-1zM12 5.4c1.5 0 2.7-.3 2.7-.8S13.5 3.8 12 3.8s-2.7.3-2.7.8.9.8 2.7.8zM12 8.3a1.2 1.2 0 0 0-1.2 1.2v4.6a2 2 0 1 0 2.4 0V9.5A1.2 1.2 0 0 0 12 8.3z"/></svg>`,
} as const;

/** The colours of curtains and windows, the same on the plan, in a room and in a window. */
export const HV = { frame: "#c9d1dc", fabric: "#b9c1cb", stripe: "#a5aeb9" } as const;

/** The SVG namespace. */
export const SVGNS = "http://www.w3.org/2000/svg";
