/**
 * Now playing's Speakers: each room's volume and the group's, which moves them together, and rooms
 * taken into and out of the group.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { num, or, type Yaml } from "../../core/values.ts";
import { and, mmss, orBlank, type MusicModel, type Unit } from "../../model/music.ts";
import { attrsOf, groupVolume, unitAt, volumeTargets } from "../../model/music-now.ts";
import { busyText } from "../../model/music-play.ts";
import type { Action, Actions } from "./actions.ts";
import { mark, pend, unpend } from "./busy.ts";
import { call } from "./calls.ts";
import { dialog, snack } from "./dialogs.ts";
import { icon as ic } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { t } from "../../core/i18n.ts";

/** A volume slider: a room's, or a group's. */
export function volInput(kind: "g" | "r", key: string, v: number, name: string): TemplateResult {
  return html`<input type="range" min="0" max="100" step="1" .value=${live(String(v))} style=${live(`--v:${String(v)}%`)} data-gvol=${kind === "g" ? key : nothing} data-vol=${kind === "g" ? nothing : key} aria-label="${t("volumeOf", { name })}">`;
}

/** A volume's row: mute, down, the slider, up, and for a room in a group, taking it out. */
export function volRow(
  page: MusicPage,
  kind: "g" | "r",
  id: string,
  name: string,
  vol: number | null,
  muted: boolean,
  compact: boolean,
  gid: string,
  canRemove: boolean,
): TemplateResult {
  const v = Math.round(or(vol, 0) * 100);
  const act = kind === "g" ? "g" : "";
  const key = kind === "g" ? gid : id;
  const lbl = kind === "g" ? t("theGroup") : name;
  const mute = html`<button type="button" class="ib${muted ? " on" : ""}" data-act="${act}mute" data-e="${key}" aria-label="${t("muteName", { name: lbl })}" aria-pressed="${String(muted)}">${ic(muted ? "volOff" : "volHigh", 22)}</button>`;
  const dn = html`<button type="button" class="ib" data-act="${act}vdn" data-e="${key}" aria-label="${kind === "g" ? t("groupVolumeDown") : t("nameVolumeDown", { name })}">${ic("minus", 22)}</button>`;
  const up = html`<button type="button" class="ib" data-act="${act}vup" data-e="${key}" aria-label="${kind === "g" ? t("groupVolumeUp") : t("nameVolumeUp", { name })}">${ic("plus", 22)}</button>`;
  const rng = volInput(kind, key, v, lbl);
  const pct = html`<span class="vp" data-pct="${key}" .textContent=${live(`${muted && compact ? `${t("muted")} · ` : ""}${String(v)}%`)}></span>`;
  const nm = kind === "g" ? t("groupVolume") : name;
  if (compact) {
    const kr = mark(page, `rm:${id}`);
    const more = canRemove
      ? html`<button type="button" class="ib flat${kr.c}" aria-busy=${kr.busy} data-bk=${kr.bk} data-act="roommenu" data-e="${id}" data-g="${gid}" aria-label="${t("moreFor", { name })}" aria-haspopup="dialog">${ic("dots", 22)}</button>`
      : "";
    return html`<div class="vcard${kind === "g" ? " grp" : ""}"><div class="vl1"><span class="vn">${nm}</span>${pct}${more}</div><div class="vl2">${mute}${dn}${rng}${up}</div></div>`;
  }
  const kx = mark(page, `rm:${id}`);
  const rm = canRemove
    ? html`<button type="button" class="rm${kx.c}" aria-busy=${kx.busy} data-bk=${kx.bk} data-act="remove" data-e="${id}" data-g="${gid}" aria-label="${t("takeOutOfGroup", { name })}">${ic("close", 22)}</button>`
    : html`<span class="vx"></span>`;
  return html`<div class="vrow${kind === "g" ? " grp" : ""}"><span class="vn">${nm}</span>${mute}${dn}${rng}${up}${pct}${rm}</div>`;
}

/** Speakers: the group's volume, each room's, and the rooms that can be added. */
export function roomsHtml(
  page: MusicPage,
  md: MusicModel,
  g: Unit,
  compact: boolean,
): TemplateResult {
  const A = (id: string): Yaml => attrsOf(page._h?.states, id);
  const multi = g.members.length > 1;
  const gv = groupVolume(page._h?.states, g.members);
  const rows: TemplateResult[] = [];
  if (multi)
    rows.push(volRow(page, "g", g.id, t("groupVolume"), gv.v, gv.muted, compact, g.id, false));
  for (const id of g.members)
    rows.push(
      volRow(
        page,
        "r",
        id,
        orBlank(md.rooms.find((r) => r.id === id)?.name),
        num(A(id).volume_level) ?? null,
        !!A(id).is_volume_muted,
        compact,
        g.id,
        multi,
      ),
    );
  const others = md.rooms.filter((r) => !g.members.includes(r.id));
  const chips = others.map((r) => {
    const busy = r.busy
      ? r.busy.who.p
        ? t("whoIsPlaying", { who: r.busy.who.p.name })
        : t("playingLower")
      : "";
    const ka = mark(page, `add:${r.id}`);
    return html`<button type="button" class="chip${ka.c}" aria-busy=${ka.busy} data-bk=${ka.bk} data-act="add" data-e="${r.id}" data-g="${g.id}" ?disabled=${!r.ok} aria-label="${t("addToGroup", { name: r.name })}${busy ? `. ${t("busyThere", { busy })}` : ""}${r.ok ? "" : `, ${t("unavailableState")}`}">${ic("plus", 20)}${r.name}${busy ? html`<span class="c3"> · ${busy}</span>` : ""}${r.ok ? "" : html`<span class="c3"> · ${t("unavailableState")}</span>`}</button>`;
  });
  return html`<div class="vrows">${rows}</div>${others.length ? html`<div class="chips">${compact ? "" : html`<span class="lbl">${t("addSpeaker")}</span>`}${chips}</div>` : ""}`;
}

/** A slider moved: a song's position, or a volume; `done` when the finger lifts. */
export function range(page: MusicPage, r: EventTarget | null, done: boolean): void {
  if (!(r instanceof HTMLInputElement) || r.type !== "range") return;
  const d = r.dataset;
  const v = +r.value;
  const max = +r.max || 100;
  r.style.setProperty("--v", `${String((v / max) * 100)}%`);
  if (d.seek) {
    page.seeking = done ? null : d.seek;
    const cur = page.el.querySelector(`[data-cur="${CSS.escape(d.seek)}"]`);
    if (cur) cur.textContent = mmss(v);
    if (done)
      void call(page, "media_player", "media_seek", {
        entity_id: page.md?.unit(d.seek)?.ctl ?? d.seek,
        seek_position: v,
      });
    return;
  }
  const key = d.vol ?? d.gvol;
  if (!key) return;
  page.drag = done ? null : key;
  for (const pct of page.el.querySelectorAll(`[data-pct="${CSS.escape(key)}"]`))
    pct.textContent = `${String(v)}%`;
  // a tap sends input and change with the same value: send it once
  if (done || Date.now() - page.vt > 300) {
    page.vt = Date.now();
    const sent = (page.sent ??= {});
    const same = sent[key] === v;
    sent[key] = v;
    if (done) Reflect.deleteProperty(sent, key);
    if (!(done && same)) {
      if (d.vol) void setVolume(page, key, v / 100);
      else setGroupVolume(page, key, v / 100);
    }
  }
  if (done)
    setTimeout(() => {
      page.render();
    }, 400);
}

function setVolume(page: MusicPage, id: string, v: number): Promise<boolean> {
  return call(page, "media_player", "volume_set", {
    entity_id: id,
    volume_level: Math.max(0, Math.min(1, v)),
  });
}

/** The group's volume: every room moves by the same share, so their balance stays. */
export function setGroupVolume(page: MusicPage, gid: string, target: number): void {
  const g = page.md?.groups.find((x) => x.id === gid);
  if (!g) return;
  for (const x of volumeTargets(page._h?.states, g.members, target))
    void setVolume(page, x.id, x.v);
}

async function addRoom(page: MusicPage, id: string, gid: string): Promise<void> {
  const md = page.md;
  const r = md?.rooms.find((x) => x.id === id);
  const g = md?.groups.find((x) => x.id === gid);
  if (!r || !g) return;
  if (r.busy && r.busy.id !== g.id) {
    const q = busyText([r]);
    if (
      !(await dialog(page, {
        title: q.title,
        text: `${q.text} ${t("joins", { name: r.name, group: and(g.names) })}`,
        ok: t("takeName", { name: r.name }),
      }))
    )
      return;
  }
  const k = `add:${id}`;
  pend(page, k, (m) => m.groupOf[id]?.coord === g.coord, {
    ms: 15000,
    fail: t("didNotJoin", { name: r.name }),
  });
  page.render(true);
  void call(page, "media_player", "join", { entity_id: g.coord, group_members: [id] }, r.name).then(
    (y) => {
      if (!y) unpend(page, k);
    },
  );
}

function removeRoom(page: MusicPage, id: string, gid: string): void {
  const md = page.md;
  const g = md?.groups.find((x) => x.id === gid);
  const r = md?.rooms.find((x) => x.id === id);
  if (!g || !r) return;
  const rest = g.members.filter((x) => x !== id);
  const k = `rm:${id}`;
  pend(page, k, (m) => !m.groupOf[g.coord]?.members.includes(id), { ms: 15000 });
  page.render(true);
  void call(page, "media_player", "unjoin", { entity_id: id }, r.name).then((y) => {
    if (!y) {
      unpend(page, k);
      return;
    }
    snack(
      page,
      t("leftGroup", { name: r.name }),
      t("undo"),
      () => {
        const back = rest.map((x) => page.md?.groupOf[x]).find(Boolean);
        if (back)
          void call(
            page,
            "media_player",
            "join",
            { entity_id: back.coord, group_members: [id] },
            r.name,
          );
      },
      10000,
    );
  });
}

/** A room's volume up or down by `by`. */
function step(by: number): Action {
  return (page, d, _md, h) => {
    void setVolume(page, d.e ?? "", (num(attrsOf(h.states, d.e).volume_level) ?? 0) + by);
  };
}

/** A group's volume up or down by `by`. */
function groupStep(by: number): Action {
  return (page, d, md, h) => {
    const x = unitAt(md, d.e);
    if (!x) return;
    setGroupVolume(page, x.id, groupVolume(h.states, x.members).v + by);
  };
}

/** What a tap on a volume or a room of the group does. */
export const SPEAKER_ACTIONS: Actions = {
  mute: (page, d, _md, h) => {
    void call(page, "media_player", "volume_mute", {
      entity_id: d.e,
      is_volume_muted: !attrsOf(h.states, d.e).is_volume_muted,
    });
  },
  vdn: step(-0.02),
  vup: step(0.02),
  gmute: (page, d, md, h) => {
    const x = unitAt(md, d.e);
    if (!x) return;
    const all = x.members.every((id) => !!attrsOf(h.states, id).is_volume_muted);
    x.members.forEach((id) => {
      void call(page, "media_player", "volume_mute", { entity_id: id, is_volume_muted: !all });
    });
  },
  gvdn: groupStep(-0.02),
  gvup: groupStep(0.02),
  remove: (page, d) => {
    removeRoom(page, d.e ?? "", d.g ?? "");
  },
  roommenu: (page, d, md) => {
    void dialog(page, {
      title: md.rooms.find((r) => r.id === d.e)?.name ?? "",
      ok: t("takeOut"),
      cancel: t("cancel"),
      text: t("takeOutText"),
    }).then((y) => {
      if (y) removeRoom(page, d.e ?? "", d.g ?? "");
    });
  },
  add: (page, d) => {
    void addRoom(page, d.e ?? "", d.g ?? "");
  },
};
