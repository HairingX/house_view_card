/**
 * Play music: where it plays (Sonos rooms, a Google speaker or the stereo), whose music, and what:
 * the Sonos favorites or the person's Spotify.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { isLive } from "../../core/hass.ts";
import { isYaml, list, nonEmpty, str, text, yaml } from "../../core/values.ts";
import { warn } from "../../core/log.ts";
import {
  and,
  orBlank,
  plus,
  poss,
  type MusicModel,
  type MusicPerson,
  type Unit,
} from "../../model/music.ts";
import { favNow, type Plan } from "../../model/music-play.ts";
import type { Actions } from "./actions.ts";
import { ws } from "./calls.ts";
import { icon as ic, type MusicIcon } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { avatar, tile } from "./parts.ts";
import { spHtml } from "./spotify.ts";
import { startFav, startStereo } from "./start.ts";
import { store } from "./store.ts";
import { maUse, sonosOk, via } from "./through.ts";
import { t } from "../../core/i18n.ts";

/** The Sonos favorites' pictures, and which are radio, as read last. */
export interface FavCache {
  img: Record<string, string | null>;
  radio: Record<string, boolean>;
  at: number;
  busy?: boolean;
}

/** Play music set anew, for the person used last on this tablet, else the one logged in. */
export function newPl(page: MusicPage, md: MusicModel): Plan {
  const mine = md.people.find((p) => p.user && p.user === page._h?.user?.id);
  let person =
    nonEmpty(store.get("lastPerson")) ?? mine?.person ?? md.people[0]?.person ?? "shared";
  if (!md.people.some((p) => p.person === person) && person !== "shared")
    person = md.people[0]?.person ?? "shared";
  const pl: Plan = {
    from: null,
    g: null,
    rooms: new Set(),
    spk: null,
    last: [],
    target: "sonos",
    person,
    tab: "fav",
    path: [],
    open: {},
  };
  page.pl = pl;
  void loadFav(page);
  return pl;
}

/** Music plays where the chosen room is: its group's rooms, or the stereo. */
export function syncPl(page: MusicPage, md: MusicModel): Plan {
  const pl = page.pl ?? newPl(page, md);
  const g = page.sel === "stereo" ? null : md.unit(page.sel);
  if (page.sel === "stereo") pl.target = "stereo";
  else if (g?.spk) {
    pl.target = "speaker";
    pl.spk = g.id;
  } else {
    pl.target = "sonos";
    pl.rooms = new Set(g ? g.members : []);
  }
  pl.g = page.sel;
  pl.last = [];
  page.stTry = null;
  store.set("lastSel", page.sel === "stereo" ? "stereo" : (g?.members[0] ?? null));
  return pl;
}

function playState(page: MusicPage, md: MusicModel, pl: Plan) {
  const person = md.people.find((p) => p.person === pl.person) ?? null;
  const st = md.stereo;
  // this person's Spotify sees the stereo right now
  const reach = person && st?.ok ? (st.reach[person.person] ?? null) : null;
  if (pl.target === "stereo" && !st) pl.target = "sonos";
  const spks = md.spk.filter((u) => maUse(page, u.id));
  if (pl.target === "speaker" && !spks.length) pl.target = "sonos";
  if (pl.target === "speaker" && !spks.some((u) => u.id === pl.spk)) pl.spk = null;
  // Spotify on Sonos: through Music Assistant when every room chosen (or every room, before any
  // is) has its player, else as a link from one account
  const rs = pl.rooms.size ? [...pl.rooms] : md.rooms.filter((r) => r.ok).map((r) => r.id);
  const viaMa = rs.length > 0 && rs.every((id) => maUse(page, id));
  const spSonos =
    !!person?.spotify && (viaMa || (sonosOk(page) && person.person === page.m.link_account));
  const spOk =
    !!person?.spotify &&
    (pl.target === "stereo" ? !!reach : pl.target === "speaker" ? true : spSonos);
  if (pl.target === "stereo" || pl.target === "speaker") pl.tab = "sp";
  else if (pl.tab === "sp" && !spOk) pl.tab = "fav";
  const spLabel = !person?.spotify
    ? null
    : spOk
      ? "Spotify"
      : reach
        ? t("spotifyStereoOnly")
        : null;
  return { person, reach, spOk, spLabel, spks };
}

/** The Sonos favorites, the same in every room, and whose account each plays from. */
function favorites(
  page: MusicPage,
  md: MusicModel,
): { n: string; p: MusicPerson | null; radio: boolean; img: string | null }[] {
  const any = page.m.rooms
    .map((r) => page._h?.states[r.entity])
    .find((s) => s?.attributes.source_list);
  const names = list(any?.attributes.source_list)
    .filter((n): n is string => typeof n === "string")
    .filter((n) => !["TV", "Line-in"].includes(n));
  return names.map((n) => {
    const o = page.m.favorites[n];
    const p = o && o !== "shared" ? (md.people.find((x) => x.person === o) ?? null) : null;
    return { n, p, radio: !!page.fav.radio[n], img: page.fav.img[n] ?? null };
  });
}

/** Play music: where, whose and what; on a phone, a screen of its own. */
export function playHtml(page: MusicPage, md: MusicModel, compact: boolean): TemplateResult | "" {
  const pl = page.pl;
  if (!pl) return "";
  const { person, reach, spOk, spLabel, spks } = playState(page, md, pl);
  const st = md.stereo;
  const head = compact
    ? html`<div class="ph">${pl.from === "now" ? html`<button type="button" class="ib flat" data-act="pback" aria-label="${t("backToNowPlaying")}">${ic("back")}</button>` : html`<button type="button" class="ib flat" data-act="mclose" aria-label="${t("close")}">${ic("close")}</button>`}<h1>${t("playMusic")}</h1></div>`
    : html`<div class="ph"><h2 class="ptitle">${t("playMusic")}</h2></div>`;
  // where it plays
  const stLbl = !st
    ? ""
    : !st.ok
      ? t("unavailable")
      : st.tv
        ? t("tvUsesIt")
        : !st.on
          ? t("off")
          : st.playing
            ? t("playing")
            : "";
  const segB = (to: string, inner: unknown): TemplateResult =>
    html`<button type="button" role="radio" aria-checked="${String(pl.target === to)}" class="${pl.target === to ? "on" : ""}" data-act="ptarget" data-t="${to}">${inner}</button>`;
  const seg =
    st || spks.length
      ? html`<div class="seg" role="radiogroup" aria-label="${t("playsInHeading")}">${segB("sonos", "Sonos")}${spks.length ? segB("speaker", "Google") : ""}${st ? segB("stereo", html`<span>${st.name}</span>${stLbl && pl.target !== "stereo" ? html`<small>· ${stLbl}</small>` : ""}`) : ""}</div>`
      : "";
  // Google speakers, through Music Assistant: one at a time, as each plays on its own
  const spkChips = html`<div class="chips" role="radiogroup" aria-label="${t("googleSpeakers")}">${spks.map(
    (u) => {
      const on = pl.spk === u.id;
      const busy =
        u.active && u.id !== pl.g
          ? u.who.p
            ? t("whoIsPlaying", { who: u.who.p.name })
            : t("playingLower")
          : "";
      const suf = !u.ok ? t("unavailableState") : busy;
      const glyph = on
        ? ic("check", 20)
        : u.icon
          ? html`<ha-icon icon="${u.icon}"></ha-icon>`
          : ic("speaker", 20);
      return html`<button type="button" role="radio" aria-checked="${String(on)}" class="chip${on ? " on" : ""}" data-act="pspk" data-e="${u.id}" ?disabled=${!u.ok}>${glyph}${u.name}${suf ? html`<span class="c3"> · ${suf}</span>` : ""}</button>`;
    },
  )}</div>`;
  const roomChips = html`<div class="chips" role="group" aria-label="${t("sonosSpeakers")}">${md.rooms.map(
    (r) => {
      const on = pl.rooms.has(r.id);
      const busy =
        r.busy && r.busy.id !== pl.g
          ? r.busy.who.p
            ? t("whoIsPlaying", { who: r.busy.who.p.name })
            : t("playingLower")
          : "";
      const suf = !r.ok ? t("unavailableState") : busy;
      const glyph = on
        ? ic("check", 20)
        : r.icon
          ? html`<ha-icon icon="${r.icon}"></ha-icon>`
          : ic("speaker", 20);
      return html`<button type="button" role="checkbox" aria-checked="${String(on)}" class="chip${on ? " on" : ""}" data-act="proom" data-e="${r.id}" ?disabled=${!r.ok}>${glyph}${r.name}${suf ? html`<span class="c3"> · ${suf}</span>` : ""}</button>`;
    },
  )}</div>`;
  // the stereo starts only through a person's Spotify that can see it
  const noReach =
    pl.target === "stereo" && !reach && st
      ? html`<p class="hint">${person?.spotify ? t("spotifyCannotSee", { who: t("spotifyOf", { name: poss(person.name) }), name: st.name }) : t("stereoNeedsSpotify", { name: st.name })}</p>`
      : "";
  // Play through, when both may be used: Sonos plays on if Music Assistant stops working one day
  const both =
    page.m.play_through.length > 1 &&
    Object.values({ ...page.m.ma }).some((x) => page._h?.states[x]);
  const maDown =
    via(page) === "assistant" && !Object.keys({ ...page.m.ma }).some((id) => maUse(page, id));
  const viaB = (v: string, label: string): TemplateResult =>
    html`<button type="button" role="radio" aria-checked="${String(via(page) === v)}" class="${via(page) === v ? "on" : ""}" data-act="pvia" data-v="${v}">${label}</button>`;
  const through = !both
    ? ""
    : html`<h3 class="h3" id="pvia">${t("playThrough")}</h3><div class="seg" role="radiogroup" aria-labelledby="pvia">${viaB("assistant", "Music Assistant")}${viaB("sonos", "Sonos")}</div>${maDown ? html`<p class="hint">${t("maNotAnswering")}</p>` : ""}`;
  const noSp =
    pl.target === "speaker" && !person?.spotify
      ? html`<p class="hint">${t("googleNeedsSpotify")}</p>`
      : "";
  const where =
    pl.target === "stereo"
      ? html`${stereoHint(page, md)}${noReach}`
      : pl.target === "speaker"
        ? html`${spkChips}${pl.spk ? "" : html`<p class="hint">${t("pickGoogleSpeaker")}.</p>`}${noSp}`
        : html`${roomChips}${pl.rooms.size ? "" : html`<p class="hint">${t("pickSpeakers")}</p>`}`;
  // whose music
  const ppl = md.people.map(
    (p) =>
      html`<button type="button" role="radio" aria-checked="${String(pl.person === p.person)}" class="pchip${pl.person === p.person ? " on" : ""}" data-act="pperson" data-p="${p.person}">${avatar(p)}${p.name}</button>`,
  );
  const favs = favorites(page, md);
  const hasShared = favs.some((f) => !f.p);
  if (hasShared)
    ppl.push(
      html`<button type="button" role="radio" aria-checked="${String(pl.person === "shared")}" class="pchip${pl.person === "shared" ? " on" : ""}" data-act="pperson" data-p="shared"><span class="av" aria-hidden="true">${ic("shared", 22)}</span>${t("shared")}</button>`,
    );
  const who = html`<div class="chips" role="radiogroup" aria-labelledby="mfrom">${ppl}</div>`;
  // what
  const favDis = pl.target === "stereo" || pl.target === "speaker";
  const tabs =
    noReach || noSp
      ? ""
      : html`<div class="tabs" role="tablist" aria-label="${t("whatToPlay")}"><button type="button" role="tab" id="tfav" aria-controls="tpan" aria-selected="${String(pl.tab === "fav")}" aria-disabled=${favDis ? "true" : nothing} data-act="ptab" data-t="fav">${t("sonosFavorites")}${favDis ? ` · ${t("sonosOnly")}` : ""}</button>
    ${spLabel ? html`<button type="button" role="tab" id="tsp" aria-controls="tpan" aria-selected="${String(pl.tab === "sp")}" aria-disabled=${spOk ? nothing : "true"} data-act="ptab" data-t="sp">${spLabel}</button>` : ""}</div>`;
  const canPlay =
    pl.target === "stereo" ? !!reach : pl.target === "speaker" ? !!pl.spk : pl.rooms.size > 0;
  let panel: TemplateResult | "" = "";
  if (noReach || noSp) panel = "";
  else if (pl.tab === "fav") {
    const mine = favs.filter((f) => (pl.person === "shared" ? !f.p : f.p?.person === pl.person));
    panel = mine.length
      ? html`<div class="grid">${mine.map((f) =>
          tile(
            page,
            "pfav",
            { n: f.n },
            `fav:${f.n}`,
            favNow(md, f.n, page.started),
            canPlay,
            f.img,
            f.radio ? "radio" : "tile",
            f.n,
            f.p ? t("spotifyOf", { name: poss(f.p.name) }) : f.radio ? t("radio") : t("shared"),
          ),
        )}</div>`
      : html`<p class="note2">${pl.person === "shared" ? t("noSharedFavorites") : t("noSonosFavorites", { name: person?.name ?? "" })}</p>`;
  } else if (person) panel = spHtml(page, md, person, canPlay);
  const whereName =
    pl.target === "stereo"
      ? orBlank(st?.name)
      : pl.target === "speaker"
        ? (namesOf(md.unit(pl.spk)) ?? t("pickGoogleSpeaker"))
        : pl.rooms.size
          ? plus(md.rooms.filter((r) => pl.rooms.has(r.id)).map((r) => r.name))
          : t("pickSpeakersShort");
  const whoName =
    pl.person === "shared"
      ? t("shared")
      : person
        ? person.user && person.user === page._h?.user?.id
          ? t("nameYou", { name: person.name })
          : person.name
        : "";
  const body = compact
    ? html`${acc(pl, "where", "speaker", t("playsInHeading"), whereName, html`${seg}${where}`)}
       ${acc(pl, "who", null, t("musicFrom"), whoName, who, person)}${through}`
    : html`<h3 class="h3" id="pin">${t("playsInHeading")}</h3>${seg}${where}<h3 class="h3" id="mfrom">${t("musicFrom")}</h3>${who}${through}`;
  return html`${head}<div class="pb scroll">${body}${tabs}<div role="tabpanel" id="tpan" aria-labelledby="${pl.tab === "fav" ? "tfav" : "tsp"}">${panel}</div></div>`;
}

/** A speaker's name, or a group's rooms; null for none. */
function namesOf(u: Unit | null): string | null {
  return u ? and(u.names) : null;
}

/** Phone: a summary row that opens its choices below it. */
function acc(
  pl: Plan,
  k: string,
  icn: MusicIcon | null,
  label: string,
  value: string,
  inner: TemplateResult,
  person?: MusicPerson | null,
): TemplateResult {
  const open = !!pl.open[k];
  const glyph = icn
    ? ic(icn)
    : person
      ? avatar(person)
      : html`<span class="av" aria-hidden="true">${ic("shared", 22)}</span>`;
  return html`<button type="button" class="srow2" data-act="acc" data-k="${k}" aria-expanded="${String(open)}">${glyph}<span class="st"><small>${label}</small><b>${value}</b></span>${ic("chevron")}</button>${open ? html`<div style="display:flex;flex-direction:column;gap:10px">${inner}</div>` : ""}`;
}

/** What the stereo needs before music plays there: it starts, failed, is off, or the TV uses it. */
export function stereoHint(page: MusicPage, md: MusicModel): TemplateResult | "" {
  const st = md.stereo;
  const tried = page.stTry;
  if (!st) return "";
  if (tried?.phase === "starting")
    return html`<div class="state" role="status"><span class="sic"><span class="spin"></span></span><span><b>${st.name}</b><small>${t("startingStereo")}</small></span></div>`;
  if (tried?.phase === "failed")
    return html`<div class="state" role="alert"><span class="sic err">${ic("alert")}</span><span><b>${t("stereoDidNotStart")}</b><small>${t("checkPower")}</small></span><button type="button" class="pill" data-act="stretry">${t("tryAgain")}</button></div>`;
  if (!st.on) return html`<p class="hint">${t("stereoIsOff")}</p>`;
  if (st.tv) return html`<p class="hint">${t("takeStereoFromTvText")}</p>`;
  return "";
}

/** The pictures of the Sonos favorites, and which are radio, every 10 minutes at most. */
export async function loadFav(page: MusicPage): Promise<void> {
  if (Date.now() - page.fav.at < 600000 || page.fav.busy) return;
  page.fav.busy = true;
  const ent = page.m.rooms.map((r) => r.entity).find((id) => isLive(page._h?.states[id]));
  try {
    if (!ent) return;
    const root = await ws(page, {
      type: "media_player/browse_media",
      entity_id: ent,
      media_content_id: "",
      media_content_type: "favorites",
    });
    for (const f of list(yaml(root).children).filter(isYaml)) {
      const sub = f.can_expand
        ? await ws(page, {
            type: "media_player/browse_media",
            entity_id: ent,
            media_content_id: f.media_content_id,
            media_content_type: f.media_content_type,
          })
        : { children: [f] };
      for (const it of list(yaml(sub).children).filter(isYaml)) {
        const title = text(it.title);
        if (/audioBroadcast/i.test(str(f.media_content_id) ?? "") || it.media_class === "channel")
          page.fav.radio[title] = true;
        if (it.thumbnail) page.fav.img[title] = await sign(page, text(it.thumbnail));
      }
    }
    page.fav.at = Date.now();
    page.render();
  } catch (e) {
    warn("music: the favorites could not be read", e);
    page.fav.at = Date.now() - 540000;
  } finally {
    page.fav.busy = false;
  }
}

/** Home Assistant's own media proxy needs a signed path in an <img>. */
export async function sign(page: MusicPage, url: string): Promise<string> {
  if (!url.startsWith("/")) return url;
  try {
    const r = await ws(page, { type: "auth/sign_path", path: url, expires: 86400 });
    return nonEmpty(yaml(r).path) ?? url;
  } catch {
    return url;
  }
}

/** What a tap in Play music does. */
export const PLAY_ACTIONS: Actions = {
  "play-new": (page, _d, md) => {
    syncPl(page, md).from = "bar";
    page.mopen = true;
    page.layer = null;
    void loadFav(page);
    page.focusTo = "#mlayer .ph button";
    page.render(true);
  },
  mclose: (page) => {
    page.mopen = false;
    page.render(true);
  },
  else: (page, _d, md) => {
    // Music, for this room
    const np = syncPl(page, md);
    if (page.compact) {
      np.from = "now";
      page.layer = null;
      page.mopen = true;
      void loadFav(page);
    } else {
      page.sheet = null;
      page.focusTo = "#music .ph h2";
    }
    page.render(true);
  },
  pback: (page) => {
    page.mopen = false;
    page.layer = "now";
    page.render(true);
  },
  ptarget: (page, d, md) => {
    const pl = page.pl;
    if (!pl) return;
    page.fresh = true;
    pl.target = d.t ?? "";
    page.stTry = null;
    if (d.t === "speaker" && !pl.spk) pl.spk = md.unit(page.sel)?.spk ? page.sel : null;
    page.render(true);
  },
  pspk: (page, d) => {
    const pl = page.pl;
    if (pl) pl.spk = d.e ?? null;
    page.render(true);
  },
  pvia: (page, d) => {
    store.set("via", d.v);
    page.fresh = true;
    page.render(true);
  },
  proom: (page, d) => {
    const pl = page.pl;
    if (!pl) return;
    const e = d.e ?? "";
    if (pl.rooms.has(e)) pl.rooms.delete(e);
    else pl.rooms.add(e);
    pl.last = [];
    page.render(true);
  },
  pperson: (page, d) => {
    const pl = page.pl;
    if (!pl) return;
    page.fresh = true;
    pl.person = d.p ?? "";
    pl.path = [];
    store.set("lastPerson", d.p);
    page.render(true);
  },
  ptab: (page, d) => {
    const pl = page.pl;
    if (!pl) return;
    page.fresh = true;
    pl.tab = d.t ?? "";
    pl.path = [];
    page.render(true);
  },
  acc: (page, d) => {
    const pl = page.pl;
    if (!pl) return;
    pl.open[d.k ?? ""] = !pl.open[d.k ?? ""];
    page.render(true);
  },
  pfav: (page, d) => {
    void startFav(page, d.n ?? "");
  },
  stretry: (page) => {
    void page.stTry?.run();
  },
  stcont: (page, _d, md) => {
    const pl = page.pl;
    const person = md.people.find((p) => p.person === pl?.person);
    if (person) void startStereo(page, person, null, null, null, "stcont");
  },
};
