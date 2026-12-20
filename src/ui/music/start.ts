/**
 * Starting music: the chosen rooms made one group, a favorite or Spotify started there through
 * Music Assistant or Sonos, the stereo woken onto a person's Spotify, and songs added to a queue.
 * What starts is remembered, so the page can say what plays where.
 *
 * @packageDocumentation
 */

import type { HassEntity } from "../../core/hass.ts";
import {
  OFF,
  and,
  orBlank,
  poss,
  spLink,
  type MusicModel,
  type MusicPerson,
  type Unit,
} from "../../model/music.ts";
import { unitName } from "../../model/music-now.ts";
import {
  busyText,
  isStarted,
  settleCtx,
  snapshot,
  type StartSnap,
} from "../../model/music-play.ts";
import { queueTarget, type QueueTarget, type SpSel } from "../../model/music-spotify.ts";
import { pend, unpend } from "./busy.ts";
import { call, quiet } from "./calls.ts";
import { dialog, snack } from "./dialogs.ts";
import type { MusicPage } from "./page.ts";
import { store } from "./store.ts";
import { maUse, sonosOk } from "./through.ts";
import { t } from "../../core/i18n.ts";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** What was started here stays the room's "from" while its queue is the one it got then. */
export function ctxCheck(page: MusicPage, md: MusicModel): void {
  if (settleCtx(md, page.ctx, (k) => !!page.busy?.has(k))) store.set("ctx", page.ctx);
}

/** What a room, and its Music Assistant player, play now. */
function snap(page: MusicPage, coord: string, ma?: string | null): StartSnap {
  return snapshot(page._h?.states, coord, ma, Date.now());
}

/** The room plays something new, or it was not playing, or a few seconds went by. */
function hasStarted(page: MusicPage, coord: string, before: StartSnap): boolean {
  return isStarted(page._h?.states, coord, before, Date.now());
}

/** The chosen rooms become one group: a coordinator already there stays, the rest join, others go. */
export async function joinRooms(page: MusicPage): Promise<string | null> {
  const md = page.md;
  const pl = page.pl;
  if (!md || !pl) return null;
  const want = [...pl.rooms].filter((id) => md.rooms.some((r) => r.id === id && r.ok));
  if (!want.length) return null;
  const busy = md.rooms.filter((r) => want.includes(r.id) && r.busy && r.busy.id !== pl.g);
  if (busy.length) {
    const say = busyText(busy);
    if (
      !(await dialog(page, {
        title: say.title,
        text: say.text,
        ok: busy.length > 1 ? t("takeThem") : t("takeName", { name: orBlank(busy[0]?.name) }),
      }))
    )
      return null;
  }
  const inWant = (g: Unit): number => g.members.filter((x) => want.includes(x)).length;
  const coord = [
    ...want
      .map((id) => md.groupOf[id])
      .filter((g): g is Unit => !!g && want.includes(g.coord))
      .sort((a, b) => inWant(b) - inWant(a))
      .map((g) => g.coord),
    ...want,
  ]
    .slice(0, 1)
    .join("");
  const cur = [...new Set(md.groupOf[coord]?.members)];
  for (const id of cur)
    if (
      id !== coord &&
      !want.includes(id) &&
      !(await call(page, "media_player", "unjoin", { entity_id: id }))
    )
      return null;
  const add = want.filter((id) => id !== coord && !cur.includes(id));
  if (
    add.length &&
    !(await call(page, "media_player", "join", { entity_id: coord, group_members: add }))
  )
    return null;
  store.set("lastRooms", want);
  return coord;
}

/** The page works with where music starts now; you stay where you are, a message says what starts where. */
export function markStarted(
  page: MusicPage,
  coord: string,
  what: string | null | undefined,
  key?: string | null,
  ma?: boolean,
): void {
  const md = page.md;
  const pl = page.pl;
  if (!md || !pl) return;
  const u = coord === "stereo" ? null : md.unit(coord);
  const spk = !!u?.spk;
  const names =
    coord === "stereo"
      ? [md.stereo?.name ?? ""]
      : u?.spk
        ? [u.name]
        : [...pl.rooms]
            .map((id) => md.rooms.find((r) => r.id === id)?.name)
            .filter((x): x is string => !!x);
  page.sel = coord;
  page.selAt = Date.now();
  page.selRooms = null;
  pl.g = coord;
  if (key) page.started = { key, coord, what };
  if (what && coord !== "stereo") {
    page.ctx[coord] = {
      n: what,
      key: key ?? undefined,
      qs: null,
      ...(ma ? { ma: true, p: pl.person } : {}),
    };
    store.set("ctx", page.ctx);
  }
  store.set("lastSel", coord === "stereo" ? "stereo" : spk ? coord : ([...pl.rooms][0] ?? coord));
  page.render(true);
  if (what && coord !== "stereo")
    snack(page, t("startingWhatIn", { what, where: and(names) }), "", null, 6000);
}

/** Starts a Sonos favorite in the rooms chosen. */
export async function startFav(page: MusicPage, name: string): Promise<void> {
  const k = `fav:${name}`;
  // the tile shows it at once, as a question may come first
  pend(page, k, () => false, { ms: 60000 });
  page.render(true);
  const coord = await joinRooms(page);
  if (!coord) {
    unpend(page, k);
    return;
  }
  const before = snap(page, coord);
  pend(page, k, () => hasStarted(page, coord, before), {
    ms: 30000,
    fail: t("nameDidNotStart", { name }),
  });
  markStarted(page, coord, name, k);
  if (
    !(await call(page, "media_player", "select_source", { entity_id: coord, source: name }, name))
  )
    unpend(page, k);
}

/** What Play next and Add to queue add to, for this person's music. */
export function qTarget(page: MusicPage, person: MusicPerson | undefined): QueueTarget | null {
  const md = page.md;
  const pl = page.pl;
  if (!person || !md || !pl) return null;
  return queueTarget(md, pl, sonosOk(page) && person.person === page.m.link_account);
}

/** Plays from Spotify in the chosen place. shuffle: true, false (in order), null (as it is). */
export async function spGo(
  page: MusicPage,
  person: MusicPerson,
  sel: SpSel | null,
  _how: string,
  shuffle: boolean | null,
): Promise<void> {
  const pl = page.pl;
  const md = page.md;
  if (!sel || !pl || !md) return;
  const k = sel.key.startsWith("spall:") ? sel.key : `sp:${sel.key}`;
  if (pl.target === "stereo") {
    await startStereo(
      page,
      person,
      sel.ctx ?? orBlank(sel.uris[0]),
      sel.ctx ?? sel.type,
      sel.title,
      k,
      shuffle,
    );
    return;
  }
  const links = sel.uris.map(spLink);
  pend(page, k, () => false, { ms: 60000 });
  page.render(true);
  let coord: string | null;
  if (pl.target === "speaker") {
    // a Google speaker: through its Music Assistant player
    const u = md.unit(pl.spk);
    if (!u || !maUse(page, u.id)) {
      unpend(page, k);
      return;
    }
    if (u.active && u.id !== pl.g) {
      const say = busyText([{ name: and(u.names), busy: u }]);
      if (
        !(await dialog(page, {
          title: say.title,
          text: say.text,
          ok: t("takeName", { name: and(u.names) }),
        }))
      ) {
        unpend(page, k);
        return;
      }
    }
    coord = u.id;
  } else {
    coord = await joinRooms(page);
    if (!coord) {
      unpend(page, k);
      return;
    }
  }
  const at = coord;
  // Music Assistant plays it there when chosen and it has the player, else Sonos plays the link
  const ma = maUse(page, at);
  const sonosLink =
    pl.target !== "speaker" && sonosOk(page) && person.person === page.m.link_account;
  if (!ma && !sonosLink) {
    unpend(page, k);
    snack(
      page,
      t("noMaPlayer", {
        where: unitName(page.md, at),
        who: t("spotifyOf", { name: poss(person.name) }),
      }),
      "",
      null,
      10000,
    );
    return;
  }
  const before = snap(page, at, ma);
  pend(page, k, () => hasStarted(page, at, before), {
    ms: 30000,
    fail: t("nameDidNotStart", { name: sel.title }),
  });
  markStarted(page, at, sel.title, k, !!ma);
  const mt = ["track", "album", "playlist", "artist"].includes(sel.type)
    ? { media_type: sel.type }
    : {};
  // Sonos: the first song replaces the queue, the rest are added after it, then it shuffles them or not
  const viaSonos = async (): Promise<boolean> => {
    let ok = await call(
      page,
      "media_player",
      "play_media",
      { entity_id: at, media_content_id: links[0], media_content_type: "music" },
      sel.title,
    );
    for (const l of links.slice(1))
      if (ok)
        ok = await call(
          page,
          "media_player",
          "play_media",
          { entity_id: at, media_content_id: l, media_content_type: "music", enqueue: "add" },
          sel.title,
        );
    if (ok && shuffle !== null)
      await quiet(page, "media_player", "shuffle_set", { entity_id: at, shuffle });
    return ok;
  };
  let ok: boolean;
  if (ma) {
    // Music Assistant shuffles what it is given when its queue shuffles; an album turns that off,
    // so Shuffle says it again after
    if (shuffle !== null)
      await quiet(page, "media_player", "shuffle_set", { entity_id: ma, shuffle });
    ok = await call(
      page,
      "music_assistant",
      "play_media",
      {
        entity_id: ma,
        media_id: sel.ma ?? (links.length > 1 ? links : links[0]),
        ...(sel.ma ? { media_type: "playlist" } : mt),
        enqueue: "replace",
      },
      sel.title,
    );
    if (ok && shuffle)
      await quiet(page, "media_player", "shuffle_set", { entity_id: ma, shuffle: true });
  } else ok = await viaSonos();
  if (!ok) {
    unpend(page, k);
    // Music Assistant did not take it: Sonos itself can, when it plays this account's links
    if (ma && sonosLink)
      snack(
        page,
        t("maCouldNotPlay", { name: sel.title }),
        t("playThroughSonos"),
        () => {
          const b0 = snap(page, at);
          pend(page, k, () => hasStarted(page, at, b0), { ms: 30000 });
          markStarted(page, at, sel.title, k);
          void viaSonos().then((y) => {
            if (!y) unpend(page, k);
          });
        },
        12000,
      );
  }
}

/** Adds to what plays now: next, after the song playing, or at the end. Spotify Connect adds songs at the end only. */
export async function spQueue(
  page: MusicPage,
  person: MusicPerson,
  sel: SpSel | null,
  how: string,
  q: QueueTarget | null = qTarget(page, person),
): Promise<void> {
  if (!q || !sel) return;
  const k = sel.key.startsWith("spq:") ? sel.key : `sp:${sel.key}`;
  const n = sel.uris.length;
  pend(page, k, () => false, { ms: 120000, label: t("adding") });
  page.render(true);
  let ok: boolean;
  if (q.kind === "ma")
    ok = await call(
      page,
      "music_assistant",
      "play_media",
      {
        entity_id: q.ent,
        media_id: sel.ma ?? (n > 1 ? sel.uris.map(spLink) : spLink(orBlank(sel.uris[0]))),
        ...(sel.ma
          ? { media_type: "playlist" }
          : ["track", "album", "playlist", "artist"].includes(sel.type)
            ? { media_type: sel.type }
            : {}),
        enqueue: how,
      },
      sel.title,
    );
  else {
    // one at a time; next puts each right after the song playing, so the last goes first
    const uris = how === "next" ? [...sel.uris].reverse() : sel.uris;
    ok = true;
    for (const u of uris)
      if (ok)
        ok = await call(
          page,
          "media_player",
          "play_media",
          q.kind === "sonos"
            ? {
                entity_id: q.ent,
                media_content_id: spLink(u),
                media_content_type: "music",
                enqueue: how,
              }
            : {
                entity_id: q.ent,
                media_content_id: u,
                media_content_type: `spotify://${sel.type}`,
                enqueue: "add",
              },
          sel.title,
        );
  }
  unpend(page, k);
  if (ok)
    snack(
      page,
      how === "next"
        ? t("playsNextIn", { name: sel.title, where: q.name })
        : t("addedToQueueIn", { name: sel.title, where: q.name }),
      "",
      null,
      6000,
    );
}

/** The receiver on, on its Spotify input, then that person's Spotify plays there. */
export async function startStereo(
  page: MusicPage,
  person: MusicPerson,
  uri: string | null,
  type: string | null,
  title: string | null,
  key: string,
  shuffle: boolean | null = null,
): Promise<void> {
  const md = page.md;
  const st = md?.stereo;
  if (!st) return;
  const sc = st.c;
  const R = sc.entity;
  if (
    st.tv &&
    !(await dialog(page, {
      title: t("takeStereoFromTv"),
      text: t("takeStereoFromTvText"),
      ok: t("playMusic"),
    }))
  )
    return;
  const run = async (): Promise<void> => {
    page.stTry = { phase: "starting", t0: Date.now(), run };
    if (key)
      pend(page, key, (m) => !!m.stereo?.playing && m.stereo.sp === person.spotify, {
        ms: 45000,
      });
    page.render(true);
    const fail = (): void => {
      if (page.stTry) page.stTry.phase = "failed";
      if (key) page.busy?.delete(key);
      page.render(true);
    };
    const s: HassEntity | undefined = page._h?.states[R];
    const who = t("spotifyOf", { name: poss(person.name) });
    if (!s || OFF.includes(s.state)) {
      if (!(await call(page, "media_player", "turn_on", { entity_id: R }, st.name))) {
        fail();
        return;
      }
      // a receiver ignores commands while it wakes
      await sleep(4000);
    }
    if (page._h?.states[R]?.attributes.source !== sc.spotify_source) {
      if (
        !(await call(
          page,
          "media_player",
          "select_source",
          { entity_id: R, source: sc.spotify_source },
          st.name,
        ))
      ) {
        fail();
        return;
      }
      await sleep(1500);
    }
    const dev = page.md?.stereo?.reach[person.person] ?? st.reach[person.person];
    if (
      !dev ||
      !(await call(
        page,
        "media_player",
        "select_source",
        { entity_id: person.spotify, source: dev },
        who,
      ))
    ) {
      fail();
      return;
    }
    await sleep(1000);
    // a choice plays at once; Continue moves what plays, or played last, over and makes sure it plays
    if (uri && shuffle !== null)
      await quiet(page, "media_player", "shuffle_set", { entity_id: person.spotify, shuffle });
    if (
      !(await (uri
        ? call(
            page,
            "media_player",
            "play_media",
            {
              entity_id: person.spotify,
              media_content_id: uri,
              media_content_type: `spotify://${type ?? ""}`,
            },
            who,
          )
        : call(page, "media_player", "media_play", { entity_id: person.spotify }, who)))
    ) {
      fail();
      return;
    }
    const ok = await wait(
      () => !!page.md?.stereo?.playing && page.md.stereo.sp === person.spotify,
      20000,
    );
    if (!ok) {
      fail();
      return;
    }
    page.stTry = null;
    markStarted(page, "stereo", title, key);
  };
  await run();
}

function wait(fn: () => boolean, ms: number): Promise<boolean> {
  return new Promise((res) => {
    const t0 = Date.now();
    const f = (): void => {
      if (fn()) {
        res(true);
        return;
      }
      if (Date.now() - t0 > ms) {
        res(false);
        return;
      }
      setTimeout(f, 500);
    };
    f();
  });
}
