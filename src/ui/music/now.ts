/**
 * Now playing: the bar along the bottom with the chosen room's music, and the sheet it opens over
 * the Music (a screen of its own on a phone) with its transport, position, volumes and sleep timer.
 *
 * @packageDocumentation
 */

import { html, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { nonEmpty, num, or, text, type Yaml } from "../../core/values.ts";
import { and, mmss, plus, type MusicModel, type Stereo, type Unit } from "../../model/music.ts";
import { clockTime, fromOf, selInfo, stereoState, unitAt } from "../../model/music-now.ts";
import type { Actions } from "./actions.ts";
import { mark, startingIn, type BusyMark } from "./busy.ts";
import { call } from "./calls.ts";
import { drawn } from "./dialogs.ts";
import { icon as ic, type MusicIcon } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { avatar, big, ppBtn, spinBtn, nowLine, placeNames, whoLine, whoView } from "./parts.ts";
import { queueHtml } from "./queue.ts";
import { roomsHtml, volInput, volRow } from "./speakers.ts";
import { sleepEnd, store, storedSleep } from "./store.ts";

/** What a transport row needs. */
export interface Transport {
  readonly playing: boolean;
  readonly radio: boolean;
  readonly line: boolean;
  readonly shuffle: boolean;
  readonly repeat: string;
}

/** The bar: the chosen room's music, play/pause, previous and next, and its volume on a tablet. */
export function barHtml(page: MusicPage, md: MusicModel): TemplateResult | "" {
  const C = !!page.compact;
  const x = selInfo(md, page.sel, page._h?.states, page.ctx);
  if (!x) return "";
  const open = C ? !!page.layer : !!page.sheet;
  const id = x.id;
  const sn = startingIn(page, x.id);
  if (sn) {
    x.title = `Starting ${sn}…`;
    x.by = "";
    x.from = null;
    x.who = null;
    x.pp = true;
    x.skip = false;
    x.starting = true;
  }
  const kp = mark(page, `prev:${x.id}`);
  const kn = mark(page, `next:${x.id}`);
  const tr = !x.pp
    ? ""
    : html`${x.skip && !C ? html`<button type="button" class="tb big${kp.c}" aria-busy=${kp.busy} data-bk=${kp.bk} data-act="prev" data-g="${id}" aria-label="Previous song">${ic("prev", 30)}</button>` : ""}${x.starting ? spinBtn("pp", C ? 28 : 32) : ppBtn(page, "pp", x.id, x.playing, x.name, C ? 28 : 32)}${x.skip && !C ? html`<button type="button" class="tb big${kn.c}" aria-busy=${kn.busy} data-bk=${kn.bk} data-act="next" data-g="${id}" aria-label="Next song">${ic("next", 30)}</button>` : ""}`;
  let vol: TemplateResult | "" = "";
  if (!C && x.vol) {
    const v = Math.round(or(x.vol.v, 0) * 100);
    const act = x.vol.kind === "g" ? "g" : "";
    vol = html`<div class="npv"><button type="button" class="ib${x.vol.muted ? " on" : ""}" data-act="${act}mute" data-e="${x.vol.key}" aria-label="Mute ${x.vol.name}" aria-pressed="${String(x.vol.muted)}">${ic(x.vol.muted ? "volOff" : "volHigh", 22)}</button>
      ${volInput(x.vol.kind, x.vol.key, v, x.vol.name)}<span class="vp" data-pct="${x.vol.key}" .textContent=${live(`${String(v)}%`)}></span></div>`;
  }
  const cover = x.pic
    ? html`<img src="${x.pic}" alt="">`
    : x.pp
      ? ic("note", C ? 24 : 28)
      : big(x.icons[0]);
  const what = x.starting
    ? html`<span class="gq"><span class="gt sti">${x.title}</span></span>`
    : x.pp
      ? nowLine(x.title, x.by, x.from, x.radio)
      : html`<span class="gq none"><span class="gt">${x.title}</span></span>`;
  return html`<button type="button" class="npi" data-act="np" aria-expanded="${String(open)}" aria-label="${open ? "Close" : "Open"} Now playing: ${x.name}"><span class="cover">${cover}</span>
    <span class="gtx"><span class="gw">${placeNames(x.names, x.icons)}</span>${what}</span></button>${x.who && !x.starting ? html`<span class="who" title="${x.who.name}">${avatar(x.who)}</span>` : ""}<div class="nptr">${tr}</div>${vol}
    <button type="button" class="ib npx" data-act="np" aria-expanded="${String(open)}" aria-label="${open ? "Close" : "Open"} Now playing" title="Now playing">${ic("chevron")}</button>`;
}

/** Now playing, or its queue: over the Music on a tablet, its own screen on a phone. */
export function sheetHtml(
  page: MusicPage,
  md: MusicModel,
  kind: string,
  compact: boolean,
): TemplateResult | "" {
  if (kind === "queue") return queueHtml(page, md, compact);
  if (page.sel === "stereo") return md.stereo ? stereoHtml(page, md.stereo, compact) : "";
  const g = md.unit(page.sel);
  return g ? groupHtml(page, md, g, compact) : "";
}

function closeBtn(compact: boolean): TemplateResult {
  return html`<button type="button" class="ib${compact ? " flat" : ""} npc" data-act="npclose" aria-label="Close Now playing" title="Close">${ic("chevron")}</button>`;
}

function transport(page: MusicPage, g: Transport, id: string): TemplateResult {
  const pp = ppBtn(page, "pp", id, g.playing, "", 34);
  // radio: nothing to skip, seek or shuffle
  if (g.radio || g.line) return html`<div class="tr solo">${pp}</div>`;
  const rep: [MusicIcon, string] =
    g.repeat === "all"
      ? ["repeat", "Repeat: all"]
      : g.repeat === "one"
        ? ["repeatOne", "Repeat: one song"]
        : ["repeat", "Repeat: off"];
  const k = (a: string): BusyMark => mark(page, `${a}:${id}`);
  const ks = k("shuffle");
  const kp = k("prev");
  const kn = k("next");
  const kr = k("repeat");
  return html`<div class="tr"><button type="button" class="tb${g.shuffle ? " on" : ""}${ks.c}" aria-busy=${ks.busy} data-bk=${ks.bk} data-act="shuffle" data-g="${id}" aria-label="Shuffle" aria-pressed="${String(g.shuffle)}">${ic("shuffle")}</button>
    <button type="button" class="tb big${kp.c}" aria-busy=${kp.busy} data-bk=${kp.bk} data-act="prev" data-g="${id}" aria-label="Previous song">${ic("prev", 32)}</button>${pp}
    <button type="button" class="tb big${kn.c}" aria-busy=${kn.busy} data-bk=${kn.bk} data-act="next" data-g="${id}" aria-label="Next song">${ic("next", 32)}</button>
    <button type="button" class="tb${g.repeat !== "off" ? " on" : ""}${kr.c}" aria-busy=${kr.busy} data-bk=${kr.bk} data-act="repeat" data-g="${id}" aria-label="${rep[1]}">${ic(rep[0])}</button></div>`;
}

function seek(g: Unit, id: string): TemplateResult | "" {
  if (g.radio || g.line || !(g.dur > 0)) return "";
  return html`<div class="seek"><span class="tc" data-cur="${id}" .textContent=${mmss(g.pos)}></span><input type="range" min="0" max="${Math.round(g.dur)}" step="1" data-seek="${id}" aria-label="Position in the song" aria-valuetext="${mmss(g.pos)} of ${mmss(g.dur)}"><span class="tc end">${mmss(g.dur)}</span></div>`;
}

function groupHtml(page: MusicPage, md: MusicModel, g: Unit, compact: boolean): TemplateResult {
  const id = g.id;
  const w = g.listed ? whoView(g.who, true) : null;
  const end = g.spk ? null : sleepEnd(g.coord);
  const qok = g.listed && !g.ma && !g.radio && !g.connect && !g.line && (g.qsize ?? 0) > 0;
  const art = html`<div class="art">${g.listed && g.pic ? html`<img src="${g.pic}" alt="">` : ic(g.listed ? "note" : "speaker", compact ? 44 : 64)}</div>`;
  const whoH = whoLine(w);
  const from = g.listed ? fromOf(g, page.ctx) : null;
  const sub = !g.listed
    ? ""
    : html`${g.radio ? html`<div class="live"><i></i>Live radio</div>` : g.artist ? html`<div class="t2">${g.artist}</div>` : ""}${from ? html`<div class="t3">${ic(g.radio ? "radio" : "queue", 18)}<span>${from}</span></div>` : ""}`;
  const other = g.listed ? "Play something else" : "Play music";
  const sleepLbl = end ? `Stops ${clockTime(end, page.locale)}` : "Sleep timer";
  const sleepB =
    !g.listed || g.spk
      ? ""
      : compact
        ? html`<button type="button" class="ib${end ? " on" : " flat"}" data-act="sleep" data-g="${id}" aria-label="${end ? `Sleep timer: music stops at ${clockTime(end, page.locale)}` : "Sleep timer"}">${ic("sleep")}</button>`
        : html`<button type="button" class="pill${end ? " on" : ""}" data-act="sleep" data-g="${id}">${ic("sleep", 22)}${sleepLbl}</button>`;
  const kc = mark(page, `clear:${g.coord}`);
  const clr = !g.listed
    ? ""
    : compact
      ? html`<button type="button" class="ib flat${kc.c}" aria-busy=${kc.busy} data-bk=${kc.bk} data-act="clear" data-g="${id}" aria-label="Clear ${and(g.names)}" title="Clear">${ic("clear")}</button>`
      : html`<button type="button" class="pill${kc.c}" aria-busy=${kc.busy} data-bk=${kc.bk} data-act="clear" data-g="${id}">${ic("clear", 22)}Clear</button>`;
  const head = compact
    ? html`<div class="ph">${closeBtn(true)}<span style="flex:1"></span>${clr}${qok ? html`<button type="button" class="ib flat" data-act="queue" data-g="${id}" aria-label="Queue">${ic("queue")}</button>` : ""}${sleepB}</div>`
    : html`<div class="ph">${closeBtn(false)}<h2 class="pt gw">${placeNames(g.names, g.icons)}</h2>${qok ? html`<button type="button" class="pill" data-act="queue" data-g="${id}">${ic("queue", 22)}Queue</button>` : ""}${sleepB}
        ${clr}<button type="button" class="pill" data-act="else" data-g="${id}">${ic("other", 22)}${other}</button></div>`;
  const t1 = g.listed ? g.title : "Not playing";
  const ctl = g.listed ? html`${seek(g, id)}${transport(page, g, id)}` : "";
  const hero = compact
    ? html`<h1 class="pt1 gw">${placeNames(g.names, g.icons)}</h1><div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}</div></div>${ctl}
       <button type="button" class="full" data-act="else" data-g="${id}">${ic("other", 22)}${other}</button>`
    : html`<div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}${ctl}</div></div>`;
  const A: Yaml = page._h?.states[g.id]?.attributes ?? {};
  // a speaker: its own volume, as it is never grouped
  const rooms = g.spk
    ? html`<h3 class="sh">Volume</h3><div class="vrows">${volRow(page, "r", g.id, "Volume", num(A.volume_level) ?? null, !!A.is_volume_muted, compact, g.id, false)}</div>`
    : html`<h3 class="sh">Speakers</h3>${roomsHtml(page, md, g, compact)}`;
  return html`${head}<div class="pb scroll${compact ? " wide" : ""}">${hero}${rooms}</div>`;
}

function stereoHtml(page: MusicPage, st: Stereo, compact: boolean): TemplateResult {
  const w = st.active ? whoView(st.who, true) : null;
  const sp = st.sp ? page._h?.states[st.sp] : undefined;
  // the transport goes through the person's Spotify while it plays there
  const ctl = !!sp;
  const g: Transport = {
    playing: st.playing,
    radio: !ctl,
    line: false,
    shuffle: !!sp?.attributes.shuffle,
    repeat: nonEmpty(sp?.attributes.repeat) ?? "off",
  };
  const art = html`<div class="art">${st.active && st.pic ? html`<img src="${st.pic}" alt="">` : ic(st.active ? "note" : "speaker", compact ? 44 : 64)}</div>`;
  const whoH = whoLine(w);
  const src = nonEmpty(st.src) ?? (st.src ? text(st.src) : "");
  const state = st.idle ? `On${src ? ` · ${src}` : ""}` : stereoState(st);
  const sub = st.active
    ? html`${st.artist ? html`<div class="t2">${st.artist}</div>` : ""}${st.list ? html`<div class="t3">${ic("queue", 18)}<span>${st.list}</span></div>` : ""}`
    : html`<div class="t2">${state}</div>`;
  const other = st.active ? "Play something else" : "Play music";
  const tr = !st.active
    ? ""
    : ctl
      ? transport(page, g, "stereo")
      : html`<div class="tr solo"><button type="button" class="pp" data-act="pp" data-g="stereo" aria-label="${st.playing ? "Pause" : "Play"}">${ic(st.playing ? "pause" : "play", 34)}</button></div>`;
  // Turn off: the stereo itself; the TV and its inputs stay in the receiver's window on the house
  const ko = mark(page, "stoff");
  const off = !st.on
    ? ""
    : compact
      ? html`<button type="button" class="ib flat${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff" aria-label="Turn off ${st.name}">${ic("power")}</button>`
      : html`<button type="button" class="pill${ko.c}" aria-busy=${ko.busy} data-bk=${ko.bk} data-act="stoff">${ic("power", 22)}Turn off</button>`;
  const head = compact
    ? html`<div class="ph">${closeBtn(true)}<h1>${st.name}</h1>${off}</div>`
    : html`<div class="ph">${closeBtn(false)}<h2 class="pt">${st.name}</h2><button type="button" class="pill" data-act="else" data-g="stereo">${ic("other", 22)}${other}</button>${off}</div>`;
  const hero = html`<div class="hero">${art}<div class="info"><div class="t1">${st.active ? st.title : "Not playing"}</div>${sub}${whoH}${compact ? "" : tr}</div></div>${compact ? html`${tr}<button type="button" class="full" data-act="else" data-g="stereo">${ic("other", 22)}${other}</button>` : ""}`;
  const vol = st.on
    ? html`<h3 class="sh">Volume</h3><div class="vrows">${volRow(page, "r", st.c.entity, "Volume", st.vol, st.muted, compact, "stereo", false)}</div>`
    : "";
  return html`${head}<div class="pb scroll${compact ? " wide" : ""}">${hero}${vol}</div>`;
}

/** Moves every song's position on, as the song plays, without drawing the page. */
export function positions(page: MusicPage): void {
  const md = page.md;
  if (!md) return;
  for (const r of page.el.querySelectorAll<HTMLInputElement>("input[data-seek]")) {
    const g = md.unit(r.dataset.seek);
    if (!g || page.seeking === g.id) continue;
    let p = g.pos ?? 0;
    if (g.playing && g.posAt) p += (Date.now() - g.posAt) / 1000;
    p = Math.min(p, g.dur);
    r.value = String(Math.round(p));
    r.style.setProperty("--v", `${String((p / g.dur) * 100)}%`);
    r.setAttribute("aria-valuetext", `${mmss(p)} of ${mmss(g.dur)}`);
    for (const t of page.el.querySelectorAll(`[data-cur="${CSS.escape(g.id)}"]`))
      t.textContent = mmss(p);
  }
}

function sleepTimer(page: MusicPage, g: Unit | null): void {
  if (!g) return;
  const all = storedSleep();
  const end = sleepEnd(g.coord);
  const mins = page.m.sleep_minutes;
  const lbl = (m: number): string => (m % 60 ? `${String(m)} min` : `${String(m / 60)} h`);
  const sc = page.$("#scrim");
  let pick = end ? Math.round((end - Date.now()) / 60000) : 0;
  const draw = (): void => {
    const cur = (m: number): boolean => (m === 0 ? !end && !pick : pick === m);
    const status = pick
      ? `Music stops at ${clockTime(Date.now() + pick * 60000, page.locale)}`
      : end
        ? `Music stops at ${clockTime(end, page.locale)}`
        : "No sleep timer";
    sc.replaceChildren(
      ...drawn(html`<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="slt"><h2 id="slt">Sleep timer</h2><span class="dsub">${plus(g.names)}</span>
      <div class="chips" role="radiogroup" aria-labelledby="slt"><button type="button" role="radio" aria-checked="${String(cur(0))}" class="chip nob${cur(0) ? " on" : ""}" data-m="0">Off</button>${mins.map((m) => html`<button type="button" role="radio" aria-checked="${String(cur(m))}" class="chip nob${cur(m) ? " on" : ""}" data-m="${m}">${lbl(m)}</button>`)}</div>
      <div class="acts"><span class="st" role="status">${status}</span><button type="button" class="dbtn pri" data-done="1">Done</button></div></div>`)
        .childNodes,
    );
  };
  draw();
  sc.hidden = false;
  sc.onclick = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const c = t?.closest<HTMLElement>("[data-m]");
    if (c) {
      const m = Number(c.dataset.m);
      pick = m;
      if (m) {
        void call(
          page,
          "sonos",
          "set_sleep_timer",
          { entity_id: g.coord, sleep_time: m * 60 },
          and(g.names),
        );
        all[g.coord] = Date.now() + m * 60000;
      } else {
        void call(page, "sonos", "clear_sleep_timer", { entity_id: g.coord }, and(g.names));
        Reflect.deleteProperty(all, g.coord);
      }
      store.set("sleep", all);
      draw();
      return;
    }
    if (t?.closest("[data-done]") || e.target === sc) {
      sc.hidden = true;
      sc.replaceChildren();
      sc.onclick = null;
      page.render(true);
    }
  };
}

/** What a tap in Now playing does. */
export const NOW_ACTIONS: Actions = {
  np: (page) => {
    const open = page.compact ? !page.layer : !page.sheet;
    if (page.compact) page.layer = open ? "now" : null;
    else page.sheet = open ? "now" : null;
    page.focusTo = open ? (page.compact ? "#layer .npc" : "#sheet .npc") : "#np .npx";
    page.render(true);
  },
  npclose: (page) => {
    if (page.compact) page.layer = null;
    else page.sheet = null;
    page.focusTo = "#np .npx";
    page.render(true);
  },
  sleep: (page, d, md) => {
    sleepTimer(page, unitAt(md, d.g));
  },
};
