/**
 * A person's Spotify in Play music: the library's folders, their items as tiles, and the menu of
 * an item: play, shuffle, play next, add to the queue, show its songs.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { isLive } from "../../core/hass.ts";
import { isYaml, list, yaml } from "../../core/values.ts";
import { warn } from "../../core/log.ts";
import type { MusicPersonConfig } from "../../config/music.ts";
import {
  SP_CATS,
  orBlank,
  poss,
  spType,
  spTypeName,
  spUri,
  type MusicModel,
  type MusicPerson,
} from "../../model/music.ts";
import { spNow, type SpPath } from "../../model/music-play.ts";
import {
  browseItem,
  spBrowse,
  spEntry,
  spError,
  spSelection,
  type BrowseItem,
  type SpSel,
} from "../../model/music-spotify.ts";
import type { Actions } from "./actions.ts";
import { mark } from "./busy.ts";
import { ws } from "./calls.ts";
import { menu, type MenuOption } from "./dialogs.ts";
import { icon as ic } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { tile } from "./parts.ts";
import { qTarget, spGo, spQueue } from "./start.ts";
import { t } from "../../core/i18n.ts";

/** The person's Spotify, through Home Assistant's Spotify integration. */
export function spHtml(
  page: MusicPage,
  md: MusicModel,
  person: MusicPerson,
  canPlay: boolean,
): TemplateResult {
  const pl = page.pl;
  if (!pl) return html``;
  const cont =
    pl.target === "stereo"
      ? tile(
          page,
          "stcont",
          {},
          "stcont",
          null,
          canPlay,
          null,
          "play",
          t("continueOnStereo"),
          t("whatPlayedLast", { name: person.name }),
        )
      : "";
  const top = pl.path[pl.path.length - 1];
  if (!top)
    return html`<div class="grid">${cont}${SP_CATS.map(
      ([id, n, i]) =>
        html`<button type="button" class="tile" data-act="spcat" data-c="${id}" data-n="${t(n)}"><span class="tart">${ic(i, 40)}</span><span class="tn">${t(n)}</span><span class="ts">${t("spotifyOf", { name: poss(person.name) })}</span></button>`,
    )}</div>`;
  const c = page.spc[`${String(person.spotify)}|${top.id}`];
  const crumb = html`<button type="button" class="crumb" data-act="spback">${ic("chevron", 22)}${pl.path.length > 1 ? orBlank(pl.path[pl.path.length - 2]?.n) : "Spotify"}</button>`;
  if (!c || c.loading)
    return html`${crumb}<p class="hint" style="margin-top:12px">${t("gettingName", { name: top.n })}</p>`;
  if (c.error)
    return html`${crumb}<p class="hint" style="margin-top:12px">${c.msg ? t("couldNotGetWhy", { name: top.n, why: c.msg }) : t("couldNotGet", { name: top.n })}</p><button type="button" class="crumb" data-act="spretry" style="margin-top:8px">${t("tryAgain")}</button>`;
  if (!c.items.length)
    return html`${crumb}<p class="hint" style="margin-top:12px">${t("nothingHere")}</p>`;
  // a list of songs, or a playlist or album opened: Play and Shuffle it all, and add it to what plays
  const q = qTarget(page, person);
  const all = spSel(page, person, 0, true, true);
  const stereoNo = pl.target === "stereo" && !all?.ctx && !top.play;
  const k0 = mark(page, `spall:${top.id}:0`);
  const k1 = mark(page, `spall:${top.id}:1`);
  const kq = mark(page, `spq:${top.id}`);
  const dis = canPlay ? nothing : "true";
  const acts =
    all && !stereoNo
      ? html`<div class="spacts"><button type="button" class="pill pri${k0.c}" aria-busy=${k0.busy} data-bk=${k0.bk} data-act="spall" data-s="0" aria-disabled=${dis}>${ic("play", 22)}${t("play")}</button>
    <button type="button" class="pill${k1.c}" aria-busy=${k1.busy} data-bk=${k1.bk} data-act="spall" data-s="1" aria-disabled=${dis}>${ic("shuffle", 22)}${t("shuffle")}</button>
    ${q ? html`<button type="button" class="pill ico${kq.c}" aria-busy=${kq.busy} data-bk=${kq.bk} data-act="spmore" data-i="-1" aria-label="${t("moreFor", { name: top.n })}">${ic("dots", 22)}</button>` : ""}</div>`
      : "";
  return html`${crumb}${acts}<div class="grid" style="margin-top:12px">${c.items.map((it, i) => {
    const uri = spUri(it.media_content_id);
    const more = it.can_play
      ? html`<button type="button" class="tmore" data-act="spmore" data-i="${i}" aria-label="${t("moreFor", { name: it.title })}">${ic("dots", 22)}</button>`
      : "";
    return tile(
      page,
      "spitem",
      { i },
      `sp:${uri}`,
      it.can_play ? spNow(md, uri, page.started) : null,
      !it.can_play || canPlay,
      it.thumbnail,
      "tile",
      it.title,
      it.can_expand && !it.can_play ? t("openAction") : spTypeName(it),
      more,
    );
  })}</div>`;
}

function spPerson(page: MusicPage): MusicPerson | undefined {
  return page.md?.people.find((p) => p.person === page.pl?.person);
}

/** The folder open in the person's Spotify. */
export function spTop(page: MusicPage): SpPath | undefined {
  const pl = page.pl;
  return pl ? pl.path[pl.path.length - 1] : undefined;
}

/** What a tap, Play or a menu plays from the folder open. */
export function spSel(
  page: MusicPage,
  person: MusicPersonConfig | undefined,
  i: number,
  list?: boolean,
  whole?: boolean,
): SpSel | null {
  const top = spTop(page);
  if (!top) return null;
  const items = page.spc[`${person?.spotify ?? "undefined"}|${top.id}`]?.items ?? [];
  return spSelection(top, items, person, i, list, whole);
}

/**
 * A tile tapped: a folder opens; a song plays with the songs after it (alone on the stereo);
 * anything else plays as itself.
 */
export async function spItem(page: MusicPage, i: number): Promise<void> {
  const pl = page.pl;
  const person = spPerson(page);
  if (!person || !pl) return;
  const top = spTop(page);
  const it = top ? page.spc[`${person.spotify ?? ""}|${top.id}`]?.items[i] : undefined;
  if (!it) return;
  if (it.can_expand && !it.can_play) {
    spOpen(page, it);
    return;
  }
  // the stereo plays one song: Spotify keeps a queue of its own, which this page can't empty
  const song = spType(it) === "track" && pl.target !== "stereo";
  await spGo(page, person, spSel(page, person, i, song), "replace", null);
}

function spOpen(page: MusicPage, it: BrowseItem): void {
  page.fresh = true;
  page.pl?.path.push({
    id: it.media_content_id,
    type: it.media_content_type,
    n: it.title,
    play: it.can_play,
  });
  void loadSp(page);
  page.render(true);
}

/** Play or Shuffle: the whole list open. */
export async function spAll(page: MusicPage, shuffle: boolean): Promise<void> {
  const person = spPerson(page);
  const top = spTop(page);
  const sel = person ? spSel(page, person, 0, true, true) : null;
  if (person && top && sel)
    await spGo(
      page,
      person,
      { ...sel, key: `spall:${top.id}:${shuffle ? "1" : "0"}` },
      "replace",
      shuffle,
    );
}

/** ⋯ on a tile (i) or beside Play (-1): play, shuffle, play next, add to the queue, the songs. */
export async function spMenu(page: MusicPage, i: number): Promise<void> {
  const pl = page.pl;
  const person = spPerson(page);
  if (!person || !pl) return;
  const top = spTop(page);
  const whole = i < 0;
  const sel = whole ? spSel(page, person, 0, true, true) : spSel(page, person, i, false);
  if (!sel || !top) return;
  const q = qTarget(page, person);
  const it = sel.it;
  const ctr = ["playlist", "album", "artist"].includes(sel.type);
  const songs = sel.type === "track";
  const opts: MenuOption[] = [];
  if (!whole) {
    opts.push({ k: "play", n: t("play"), i: "play" });
    if (ctr) opts.push({ k: "shuffle", n: t("shuffle"), i: "shuffle" });
  }
  if (q && q.kind !== "spotify") opts.push({ k: "next", n: t("playNext"), i: "queue" });
  if (q && (q.kind !== "spotify" || songs)) opts.push({ k: "add", n: t("addToQueue"), i: "qadd" });
  if (it?.can_expand) opts.push({ k: "open", n: t("showSongs"), i: "list" });
  const r = await menu(
    page,
    sel.title,
    q
      ? t(pl.target === "stereo" ? "inName" : "playsIn", { name: q.name })
      : spTypeName(it ?? { media_content_type: top.type }),
    opts,
  );
  if (!r) return;
  if (r === "open" && it) {
    spOpen(page, it);
    return;
  }
  if (r === "play") {
    await spItem(page, i);
    return;
  }
  if (r === "shuffle") {
    await spGo(page, person, sel, "replace", true);
    return;
  }
  await spQueue(page, person, whole ? { ...sel, key: `spq:${top.id}` } : sel, r, q);
}

/** Reads the folder open, unless it was read without a failure in the last 5 minutes. */
export async function loadSp(page: MusicPage): Promise<void> {
  const pl = page.pl;
  const person = page.md?.people.find((p) => p.person === pl?.person);
  const top = pl?.path[pl.path.length - 1];
  if (!person?.spotify || !top) return;
  const key = `${person.spotify}|${top.id}`;
  const c = page.spc[key];
  if (c && !c.error && Date.now() - c.at < 300000) return;
  page.spc[key] = { loading: true, items: [], at: Date.now() };
  try {
    const via = page.m.rooms.map((r) => r.entity).find((id) => isLive(page._h?.states[id]));
    const msg = spBrowse(person.spotify, top, spEntry(page._h, person), via);
    const r = await ws(page, msg);
    page.spc[key] = {
      items: list(yaml(r).children).filter(isYaml).map(browseItem),
      at: Date.now(),
    };
  } catch (e) {
    warn("music: Spotify could not be browsed", person.spotify, top, e);
    page.spc[key] = {
      error: true,
      msg: spError(e),
      items: [],
      at: Date.now(),
    };
  }
  page.render(true);
}

/** What a tap in a person's Spotify does. */
export const SPOTIFY_ACTIONS: Actions = {
  spcat: (page, d) => {
    const pl = page.pl;
    if (!pl) return;
    page.fresh = true;
    pl.path = [{ id: d.c ?? "", type: `spotify://${d.c ?? ""}`, n: d.n ?? "" }];
    void loadSp(page);
    page.render(true);
  },
  spback: (page) => {
    const pl = page.pl;
    page.fresh = true;
    pl?.path.pop();
    page.render(true);
  },
  spretry: (page, _d, md) => {
    const pl = page.pl;
    const person = md.people.find((p) => p.person === pl?.person);
    const top = pl?.path[pl.path.length - 1];
    if (person && top) Reflect.deleteProperty(page.spc, `${person.spotify ?? ""}|${top.id}`);
    void loadSp(page);
    page.render(true);
  },
  spitem: (page, d) => {
    void spItem(page, Number(d.i));
  },
  spall: (page, d) => {
    void spAll(page, d.s === "1");
  },
  spmore: (page, d) => {
    void spMenu(page, Number(d.i));
  },
};
