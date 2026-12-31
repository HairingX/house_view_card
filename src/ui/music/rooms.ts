/**
 * Rooms: every room in the order of the configuration, the stereo and the speakers, with what plays
 * or is ready there; a tap chooses the room the page works with.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { str } from "../../core/values.ts";
import { and, type MusicModel, type Stereo, type Unit } from "../../model/music.ts";
import { fromOf, stereoState } from "../../model/music-now.ts";
import type { Actions } from "./actions.ts";
import { mark, startingIn } from "./busy.ts";
import { icon as ic } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { big, ppBtn, spinBtn, nowLine, placeNames, whoView } from "./parts.ts";
import { loadFav, newPl, syncPl } from "./play.ts";
import { store } from "./store.ts";
import { spkCard } from "./through.ts";
import { t } from "../../core/i18n.ts";

/** The room the page works with: a tap chooses it; on opening, what plays, else the room used last. */
export function pick(page: MusicPage, md: MusicModel): void {
  const ok = (id: string): boolean =>
    id === "stereo"
      ? !!md.stereo
      : md.groups.some((g) => g.id === id) || md.spk.some((u) => u.id === id && spkCard(page, u));
  if (page.sel && !ok(page.sel)) {
    // its group changed coordinator (a room left or joined): follow its rooms
    const g = (page.selRooms ?? []).map((r) => md.groupOf[r]).find(Boolean);
    page.sel = g ? g.id : null;
    if (page.sel) syncPl(page, md);
  }
  if (!page.sel) {
    const last = str(store.get("lastSel"));
    const lg = last === undefined ? undefined : md.groupOf[last];
    const lu = lg && (!lg.spk || spkCard(page, lg)) ? lg : null;
    const g =
      md.groups.find((x) => x.playing) ??
      md.spk.find((u) => spkCard(page, u) && u.playing) ??
      (md.stereo?.playing ? { id: "stereo" } : null) ??
      (last === "stereo" && md.stereo ? { id: "stereo" } : lu) ??
      md.listed[0] ??
      md.groups[0];
    page.sel = g?.id ?? (md.stereo ? "stereo" : null);
    if (page.sel) syncPl(page, md);
  }
  if (!page.pl) newPl(page, md);
  if (page.sel && page.sel !== "stereo") page.selRooms = md.unit(page.sel)?.members;
  const qok = md.groups.some((g) => g.id === page.q?.coord && g.listed);
  if (page.sheet === "queue" && !qok) page.sheet = "now";
  if (page.layer === "queue" && !qok) page.layer = "now";
}

function offCard(name: string): TemplateResult {
  return html`<div class="grow idle off"><span class="gmain" role="img" aria-label="${name}: ${t("unavailableState")}"><span class="cover">${ic("offline", 22)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${name}</span></span></span><span class="gq"><span class="gt">${t("unavailable")}</span></span></span></span></div>`;
}

/** Rooms: every room, the stereo, and the speakers that are places to play or play now. */
export function listHtml(page: MusicPage, md: MusicModel): TemplateResult {
  const sel = page.sel;
  const cards: TemplateResult[] = [];
  const seen = new Set<string>();
  // every room, always in the order of the configuration: nothing moves when music starts
  for (const r of md.rooms) {
    if (seen.has(r.id)) continue;
    const g = r.ok ? md.groupOf[r.id] : null;
    if (!g) {
      cards.push(offCard(r.name));
      continue;
    }
    g.members.forEach((id) => seen.add(id));
    cards.push(card(page, g, sel === g.id));
  }
  if (md.stereo) cards.push(stereoCard(page, md.stereo, sel === "stereo"));
  // speakers: one with a Music Assistant player is a place to play; the others only while they play
  const mas = md.spk
    .filter((u) => spkCard(page, u))
    .map((u) => (u.ok ? card(page, u, sel === u.id) : offCard(u.name)));
  const rows = md.speakers
    .filter((x) => !spkCard(page, x))
    .map((x) => {
      const k = mark(page, `spk:${x.id}`);
      return html`<div class="srow"><button type="button" class="smain" data-act="info" data-e="${x.id}" aria-label="${x.name}: ${x.title}">
    <span class="sico">${big(x.icon)}</span><span class="stx"><b>${x.name}</b><span>${x.paused ? `${t("paused")} · ` : ""}${x.title}</span></span></button>
    <button type="button" class="pill${k.c}" aria-busy=${k.busy} data-bk=${k.bk} data-act="stop-spk" data-e="${x.id}" aria-label="${t("stopName", { name: x.name })}">${ic("stop", 20)}${t("stopAction")}</button></div>`;
    });
  const spk = [...mas, ...rows];
  return html`<h2 class="lh">Sonos</h2>${cards}${spk.length ? html`<h2 class="lh more">Google</h2>${spk}` : ""}`;
}

/** A room or a group: where, what plays or is ready there, whose it is, and play/pause. */
function card(page: MusicPage, g: Unit, cur: boolean): TemplateResult {
  const id = g.id;
  const txt = and(g.names);
  const sn = startingIn(page, id);
  const cls = `grow${g.listed || sn ? "" : " idle"}${cur ? " sel" : ""}`;
  const current = cur ? "true" : nothing;
  if (sn)
    return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: ${t("startingLower", { where: sn })}" aria-busy="true"><span class="cover">${ic("note", 28)}</span><span class="gtx"><span class="gw">${placeNames(g.names, g.icons)}</span><span class="gq"><span class="gt sti">${t("startingIn", { where: sn })}</span></span></span></button>${spinBtn("rb", 28)}</div>`;
  if (!g.listed)
    return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: ${t("notPlayingLower")}"><span class="cover">${big(g.icons[0])}</span><span class="gtx"><span class="gw">${g.names.map((n) => html`<span class="rmn"><span>${n}</span></span>`)}</span><span class="gq"><span class="gt">${t("notPlaying")}</span></span></span></button></div>`;
  // paused: whose it was, when that is known (no "Checking" on old music)
  const w = g.playing || g.who.status === "known" ? whoView(g.who) : null;
  return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="${id}" aria-current=${current} aria-label="${txt}: ${g.title}${w ? ", " + w.n : ""}${g.playing ? "" : `, ${t("pausedLower")}`}">
    <span class="cover">${g.pic ? html`<img src="${g.pic}" alt="" loading="lazy">` : ic("note", 28)}</span>
    <span class="gtx"><span class="gw">${placeNames(g.names, g.icons)}</span>${nowLine(g.title, g.by, fromOf(g, page.ctx), g.radio)}</span>
    ${w ? html`<span class="who" title="${w.n}">${w.v}</span>` : ""}</button>
    ${ppBtn(page, "rb", id, g.playing, txt, 28)}</div>`;
}

function stereoCard(page: MusicPage, st: Stereo, cur: boolean): TemplateResult {
  const current = cur ? "true" : nothing;
  const sel = cur ? " sel" : "";
  const sn = startingIn(page, "stereo");
  if (sn)
    return html`<div class="grow${sel}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: ${t("startingAlone")}" aria-busy="true"><span class="cover">${ic("note", 28)}</span><span class="gtx"><span class="gw">${placeNames([st.name], [st.icon])}</span><span class="gq"><span class="gt sti">${t("startingIn", { where: sn })}</span></span></span></button>${spinBtn("rb", 28)}</div>`;
  const cls = `grow${st.active ? "" : " idle"}${sel}`;
  if (st.active) {
    // music plays there, or is paused: like a room
    const w = st.playing || st.who.status === "known" ? whoView(st.who) : null;
    return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: ${st.title}${w ? ", " + w.n : ""}${st.playing ? "" : `, ${t("pausedLower")}`}">
      <span class="cover">${st.pic ? html`<img src="${st.pic}" alt="" loading="lazy">` : ic("note", 28)}</span>
      <span class="gtx"><span class="gw">${placeNames([st.name], [st.icon])}</span>${nowLine(st.title, st.by, st.list, false)}</span>
      ${w ? html`<span class="who" title="${w.n}">${w.v}</span>` : ""}</button>
      ${ppBtn(page, "rb", "stereo", st.playing, st.name, 28)}</div>`;
  }
  const s = stereoState(st);
  const ko = mark(page, "stoff");
  // on, with nothing playing: one tap switches it off
  const pw = st.idle
    ? html`<button type="button" class="rb${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff" aria-label="${t("turnOffName", { name: st.name })}" title="${t("turnOff")}">${ic("power", 26)}</button>`
    : "";
  return html`<div class="${cls}"><button type="button" class="gmain" data-act="sel" data-g="stereo" aria-current=${current} aria-label="${st.name}: ${s.toLowerCase()}"><span class="cover">${big(st.icon)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${st.name}</span></span></span><span class="gq"><span class="gt">${s}</span></span></span></button>${pw}</div>`;
}

/** What a tap in Rooms does. */
export const ROOM_ACTIONS: Actions = {
  info: (page, d) => {
    page.card.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId: d.e },
        bubbles: true,
        composed: true,
      }),
    );
  },
  sel: (page, d, md) => {
    // the bar and Music follow the room chosen; a phone opens it: Now playing, or Music
    page.sel = d.g ?? null;
    page.selAt = Date.now();
    page.selRooms = null;
    const np = syncPl(page, md);
    if (page.compact) {
      const live = d.g === "stereo" ? md.stereo?.active : md.unit(d.g)?.listed;
      if (live) {
        page.layer = "now";
        page.focusTo = "#layer .npc";
      } else {
        np.from = "bar";
        page.mopen = true;
        void loadFav(page);
        page.focusTo = "#mlayer .ph button";
      }
    }
    page.render(true);
  },
};
