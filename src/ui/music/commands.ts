/**
 * Commands to what plays: play/pause, previous and next, shuffle and repeat, stop, Stop all music,
 * Clear, and the stereo turned off.
 *
 * @packageDocumentation
 */

import { nonEmpty } from "../../core/values.ts";
import { and, poss, type MusicModel, type Unit } from "../../model/music.ts";
import { attrsOf, nextRepeat, unitAt } from "../../model/music-now.ts";
import type { Action, Actions } from "./actions.ts";
import { pend, unpend } from "./busy.ts";
import { call } from "./calls.ts";
import { snack } from "./dialogs.ts";
import type { MusicPage } from "./page.ts";
import { store } from "./store.ts";
import { t } from "../../core/i18n.ts";

/** Stop all music: pauses the rooms, stops the speakers and the stereo, as `stop_all` says, with a way to resume the rooms. */
export function stopAll(page: MusicPage): void {
  const md = page.md;
  if (!md) return;
  const on = (k: string): boolean => page.m.stop_all.includes(k);
  pend(
    page,
    "stopall",
    (m) =>
      !(on("rooms") && m.groups.some((g) => g.playing)) &&
      !(on("speakers") && m.speakers.length) &&
      !(on("stereo") && m.stereo?.playing),
    { ms: 15000 },
  );
  page.render(true);
  const gs = on("rooms") ? md.groups.filter((g) => g.playing) : [];
  const sp = on("speakers") ? md.speakers : [];
  // a room pauses, so it can be resumed; a speaker stops
  for (const g of gs)
    void call(page, "media_player", "media_pause", { entity_id: g.ctl }, and(g.names));
  for (const x of sp) void call(page, "media_player", "media_stop", { entity_id: x.ctl });
  const st = on("stereo") && md.stereo?.playing ? md.stereo : null;
  if (st)
    void call(page, "media_player", st.sp ? "media_pause" : "media_stop", {
      entity_id: st.sp ?? st.c.entity,
    });
  const n = gs.reduce((a, g) => a + g.members.length, 0);
  const parts: string[] = [];
  if (n) parts.push(t("pausedRooms", { n }));
  if (sp.length) parts.push(t("stoppedNames", { names: and(sp.map((x) => x.name)) }));
  if (st) parts.push(t("pausedName", { name: st.name }));
  if (parts.length)
    snack(
      page,
      parts.join(" · "),
      n ? t("resumeRooms", { n }) : "",
      () => {
        gs.forEach((g) => {
          void call(page, "media_player", "media_play", { entity_id: g.ctl }, and(g.names));
        });
      },
      10000,
    );
}

/**
 * Clear, without a question: stops the room and empties its Sonos queue, so nothing is ready
 * there. Music that is not in the queue (Spotify Connect from a phone, radio) Sonos keeps after a
 * stop; the message says where to end it then.
 */
export async function clear(page: MusicPage, g: Unit | null): Promise<void> {
  if (!g) return;
  const n = and(g.names);
  const k = `clear:${g.coord}`;
  const c = g.coord;
  const first = [...g.members, c].slice(0, 1).join("");
  const tail = g.connect
    ? " " +
      (g.who.p ? t("sonosHoldsSpotifyOf", { who: poss(g.who.p.name) }) : t("sonosHoldsSpotify"))
    : g.radio
      ? " " + t("sonosHoldsRadio")
      : "";
  pend(page, k, (m) => !m.groupOf[first]?.listed, {
    ms: 15000,
    fail: t("stillReady", { name: n, what: g.title || t("musicLower") }) + tail,
  });
  page.render(true);
  if (g.ma) {
    // Music Assistant's queue there first, or it goes on with it
    if (!(await call(page, "media_player", "media_stop", { entity_id: g.ma }, n))) {
      unpend(page, k);
      return;
    }
    await call(page, "media_player", "clear_playlist", { entity_id: g.ma }, n);
  }
  // a speaker that is Music Assistant's player is stopped already
  if (g.ma !== c && !(await call(page, "media_player", "media_stop", { entity_id: c }, n))) {
    unpend(page, k);
    return;
  }
  if (!g.spk && !(await call(page, "media_player", "clear_playlist", { entity_id: c }, n))) {
    unpend(page, k);
    return;
  }
  Reflect.deleteProperty(page.ctx, c);
  store.set("ctx", page.ctx);
}

/** Previous or next: done when the song changes; previous may only start the song again, so a new position counts too. */
function skip(a: "prev" | "next"): Action {
  return (page, d, md, h) => {
    const st = d.g === "stereo";
    const x = st ? null : unitAt(md, d.g);
    const first = x?.members[0];
    const k = `${a}:${d.g ?? ""}`;
    const spId = md.stereo?.sp;
    const now = (m: MusicModel): { title?: string; posAt?: number | null } =>
      (st ? m.stereo : first ? m.groupOf[first] : undefined) ?? {};
    const b0 = now(md);
    const t0 = b0.title;
    const p0 = st ? attrsOf(h.states, spId).media_position_updated_at : b0.posAt;
    pend(
      page,
      k,
      (m) => {
        const y = now(m);
        return (
          y.title !== t0 ||
          (st ? attrsOf(page._h?.states, spId).media_position_updated_at : y.posAt) !== p0
        );
      },
      { ms: 10000 },
    );
    page.render(true);
    void call(page, "media_player", a === "prev" ? "media_previous_track" : "media_next_track", {
      entity_id: st ? spId : x?.ctl,
    }).then((y) => {
      if (!y) unpend(page, k);
    });
  };
}

/** What a tap on a command to what plays does. */
export const COMMAND_ACTIONS: Actions = {
  "stop-all": (page) => {
    stopAll(page);
  },
  "stop-spk": (page, d) => {
    const e = d.e ?? "";
    const k = `spk:${e}`;
    pend(page, k, (m) => !m.speakers.some((x) => x.id === e), { ms: 15000 });
    page.render(true);
    void call(page, "media_player", "media_stop", { entity_id: e }).then((y) => {
      if (!y) unpend(page, k);
    });
  },
  pp: (page, d, md) => {
    const prev = page.busy?.get(`pp:${d.g ?? ""}`);
    // a second tap right after the first: it is on its way
    if (prev && Date.now() - prev.t0 < 2000) return;
    if (d.g === "stereo") {
      const st = md.stereo;
      if (!st) return;
      const want = !st.playing;
      const k = "pp:stereo";
      pend(page, k, (m) => m.stereo?.playing === want, {
        want,
        fail: t(want ? "didNotStart" : "didNotPause", { name: st.name }),
      });
      page.render(true);
      void (
        st.sp
          ? call(page, "media_player", "media_play_pause", { entity_id: st.sp })
          : call(page, "media_player", st.playing ? "media_pause" : "media_play", {
              entity_id: st.c.entity,
            })
      ).then((y) => {
        if (!y) unpend(page, k);
      });
      return;
    }
    const x = unitAt(md, d.g);
    if (!x) return;
    const want = !x.playing;
    const first = [...x.members, x.id].slice(0, 1).join("");
    const k = `pp:${x.id}`;
    pend(page, k, (m) => m.groupOf[first]?.playing === want, {
      want,
      fail: t(want ? "didNotStart" : "didNotPause", { name: and(x.names) }),
    });
    page.render(true);
    void call(page, "media_player", "media_play_pause", { entity_id: x.ctl }, and(x.names)).then(
      (y) => {
        if (!y) unpend(page, k);
      },
    );
  },
  prev: skip("prev"),
  next: skip("next"),
  shuffle: (page, d, md, h) => {
    const id = d.g === "stereo" ? md.stereo?.sp : unitAt(md, d.g)?.ctl;
    const was = !!attrsOf(h.states, id).shuffle;
    const k = `shuffle:${d.g ?? ""}`;
    pend(page, k, () => !!attrsOf(page._h?.states, id).shuffle !== was, { ms: 8000 });
    page.render(true);
    void call(page, "media_player", "shuffle_set", { entity_id: id, shuffle: !was }).then((y) => {
      if (!y) unpend(page, k);
    });
  },
  repeat: (page, d, md, h) => {
    const id = d.g === "stereo" ? md.stereo?.sp : unitAt(md, d.g)?.ctl;
    const r = nonEmpty(attrsOf(h.states, id).repeat) ?? "off";
    const k = `repeat:${d.g ?? ""}`;
    pend(page, k, () => (nonEmpty(attrsOf(page._h?.states, id).repeat) ?? "off") !== r, {
      ms: 8000,
    });
    page.render(true);
    void call(page, "media_player", "repeat_set", { entity_id: id, repeat: nextRepeat(r) }).then(
      (y) => {
        if (!y) unpend(page, k);
      },
    );
  },
  clear: (page, d, md) => {
    void clear(page, unitAt(md, d.g));
  },
  stoff: (page, _d, md, h) => {
    // the person's Spotify pauses first, or it keeps playing to a receiver that is off
    const st = md.stereo;
    if (!st) return;
    const sp = st.sp && h.states[st.sp]?.state === "playing" ? st.sp : null;
    pend(page, "stoff", (m) => !m.stereo?.on, {
      ms: 25000,
      fail: t("didNotTurnOff", { name: st.name }),
    });
    page.render(true);
    void (sp ? call(page, "media_player", "media_pause", { entity_id: sp }) : Promise.resolve(true))
      .then(() => call(page, "media_player", "turn_off", { entity_id: st.c.entity }, st.name))
      .then((y) => {
        if (y) snack(page, t("turningOff", { name: st.name }), "", null, 5000);
        else unpend(page, "stoff");
      });
  },
};
