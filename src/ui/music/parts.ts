/**
 * Pieces the Music page's lists, bar and sheets share: whose music it is, where and what plays, and
 * the buttons and tiles that show a command on its way.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { or } from "../../core/values.ts";
import { plus, poss, type MusicPerson, type Who } from "../../model/music.ts";
import { mark } from "./busy.ts";
import { icon as ic, type MusicIcon } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { t } from "../../core/i18n.ts";

/** Whose music it is, as a picture, a name and a line. */
export interface WhoView {
  readonly v: TemplateResult;
  readonly n: string;
  readonly s: string;
  readonly dim?: 1;
}

/** Whose music it is, as far as it is known; null when nothing says. */
export function whoView(w: Who | undefined, big?: boolean): WhoView | null {
  const p = w?.p;
  if (w?.status === "known" && p)
    return {
      v: avatar(p, big),
      n: p.name,
      s:
        w.why === "sonos"
          ? t("whoseAccount", { who: poss(p.name) })
          : w.why === "ma"
            ? t("throughMa")
            : t("whoseSpotify", { who: poss(p.name) }),
    };
  if (w?.status === "checking")
    return {
      v: html`<span class="ring${big ? " big" : ""}" aria-hidden="true"></span>`,
      n: big ? t("checkingWho") : t("checking"),
      s: t("spotifySlow"),
      dim: 1,
    };
  if (w?.status === "unknown")
    return {
      v: html`<span class="av q${big ? " big" : ""}" aria-hidden="true">${ic("help", 28)}</span>`,
      n: t("unknownWho"),
      dim: 1,
      s:
        w.why === "radio"
          ? t("radioNotLinked")
          : w.why === "connect"
            ? t("spotifyNotLinked")
            : w.why === "ma"
              ? t("startedInMa")
              : t("notLinked"),
    };
  return null;
}

/** A person's picture, or their first letter. */
export function avatar(p: MusicPerson | null | undefined, big?: boolean): TemplateResult {
  return p?.pic
    ? html`<img class="av${big ? " big" : ""}" src="${p.pic}" alt="">`
    : html`<span class="av${big ? " big" : ""}" aria-hidden="true">${or(p?.ini, "?")}</span>`;
}

/** Where it plays: each room with its area's icon, as easy to read as what plays there. */
export function placeNames(
  names: readonly string[],
  icons: readonly (string | null)[] | undefined,
): TemplateResult[] {
  return names.map((n, i) => {
    const icn = icons?.[i];
    return html`<span class="rmn">${icn ? html`<ha-icon icon="${icn}"></ha-icon>` : ic("speaker", 20)}<span>${n}</span></span>`;
  });
}

/** What plays: the song and who sings it, and where it comes from when that is known. */
export function nowLine(
  title: string,
  by: string,
  from: string | null,
  radio: boolean,
): TemplateResult {
  return html`<span class="gq"><span class="gt">${title}${by && by !== title ? html`<span class="by"> · ${by}</span>` : ""}</span></span>${from ? html`<span class="gc">${ic(radio ? "radio" : "queue", 16)}<span>${from}</span></span>` : ""}`;
}

/** A room with nothing: its icon where the cover would be. */
export function big(icon: string | null | undefined): TemplateResult {
  return icon ? html`<ha-icon icon="${icon}"></ha-icon>` : ic("speaker", 22);
}

/** Music on its way: the ring where play/pause will be. */
export function spinBtn(cls: string, size: number): TemplateResult {
  return html`<button type="button" class="${cls} busy" aria-busy="true" aria-label="${t("starting")}" disabled>${ic("pause", size)}</button>`;
}

/** Play/pause: what it will be shows at once, with the ring until the room does it. */
export function ppBtn(
  page: MusicPage,
  cls: string,
  id: string,
  playing: boolean,
  name: string,
  size: number,
): TemplateResult {
  const k = mark(page, `pp:${id}`);
  const on = k.b ? k.b.want : playing;
  return html`<button type="button" class="${cls}${k.c}" aria-busy=${k.busy} data-bk=${k.bk} data-act="pp" data-g="${id}" aria-label="${name ? t(on ? "pauseName" : "playName", { name }) : t(on ? "pause" : "play")}">${ic(on ? "pause" : "play", size)}</button>`;
}

/** Whose music it is, as Now playing's line under the title. */
export function whoLine(w: WhoView | null): TemplateResult | "" {
  return w
    ? html`<div class="wl">${w.v}<span class="wt"><b>${w.n}</b><small>${w.s}</small></span></div>`
    : "";
}

/** A tile: its picture, name and line; a spinner while it starts, a mark while it plays. */
export function tile(
  page: MusicPage,
  act: string,
  data: { readonly n?: string; readonly i?: number },
  key: string,
  now: { readonly names: readonly string[] } | null,
  ok: boolean,
  img: string | null,
  icon: MusicIcon,
  name: string,
  sub: string,
  more?: TemplateResult | "",
): TemplateResult {
  const k = mark(page, key);
  const st = k.b
    ? html`<span class="tst" aria-hidden="true"><span class="spin"></span></span>`
    : now
      ? html`<span class="tst on" aria-hidden="true"><span class="teq">${ic("eq", 22)}</span></span>`
      : "";
  const line = k.b
    ? (k.b.label ?? t("startingDots"))
    : now
      ? t("playingIn", { where: plus(now.names) })
      : sub;
  const button = html`<button type="button" class="tile${k.c}${now && !k.b ? " now" : ""}" aria-busy=${k.busy} data-bk=${k.bk} data-act="${act}" data-n=${data.n ?? nothing} data-i=${data.i ?? nothing} aria-disabled=${ok ? nothing : "true"}>
    <span class="tart">${img ? html`<img src="${img}" alt="" loading="lazy">` : ic(icon, 40)}${st}</span><span class="tn">${name}</span><span class="ts">${line}</span></button>`;
  return more ? html`<div class="tw">${button}${more}</div>` : button;
}
