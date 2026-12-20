/**
 * A Sonos room's queue, over Now playing: its songs from the one playing, to play or take out.
 *
 * @packageDocumentation
 */

import { html, nothing, type TemplateResult } from "lit";
import { isYaml, list, nonEmpty, or, yaml, type Yaml } from "../../core/values.ts";
import { warn } from "../../core/log.ts";
import { plus, type MusicModel } from "../../model/music.ts";
import { unitAt } from "../../model/music-now.ts";
import type { Actions } from "./actions.ts";
import { pend, unpend } from "./busy.ts";
import { call, ws } from "./calls.ts";
import { icon as ic } from "./icons.ts";
import type { MusicPage } from "./page.ts";
import { t } from "../../core/i18n.ts";

/** The queue read for a room: its songs, how many show, and whether it is loading or failed. */
export interface Queue {
  readonly coord: string | undefined;
  items: Yaml[];
  loading: boolean;
  n: number;
  error?: boolean;
}

/** The queue of the room it was opened for, from the song playing. */
export function queueHtml(page: MusicPage, md: MusicModel, compact: boolean): TemplateResult | "" {
  const q = page.q;
  const g = md.groups.find((x) => x.id === q?.coord);
  if (!g || !q) return "";
  const cur = or(g.qpos, 1) - 1;
  const items = q.items;
  const head = html`<div class="ph"><button type="button" class="ib${compact ? " flat" : ""}" data-act="qback" aria-label="${t("backToNowPlaying")}">${ic("back")}</button>
    <div class="sub"><h2 class="ptitle">${t("queue")}</h2><small>${plus(g.names)}${g.qsize ? ` · ${t("nSongs", { n: g.qsize })}` : ""}</small></div></div>`;
  if (q.loading && !items.length)
    return html`${head}<div class="pb"><p class="hint">${t("gettingQueue")}</p></div>`;
  if (q.error)
    return html`${head}<div class="pb"><p class="hint">${t("noQueue")}</p><button type="button" class="crumb" data-act="qreload">${t("tryAgain")}</button></div>`;
  const from = Math.max(0, cur);
  const to = Math.min(items.length, from + (q.n || 60));
  const rows: TemplateResult[] = [];
  for (const [n, it] of items.slice(from, to).entries()) {
    const i = from + n;
    const now = i === cur;
    const title = nonEmpty(it.media_title) ?? t("song");
    const a = nonEmpty(it.media_artist) ?? "";
    rows.push(html`<div role="listitem" class="qrow${now ? " cur" : ""}" aria-current=${now ? "true" : nothing}><button type="button" class="qmain" data-act="qplay" data-i="${i}" aria-label="${now ? t("nowPlaying") : t("play")}: ${title}">
      <span class="qn">${page.busy?.get(`q:${String(i)}`) ? html`<span class="spin" aria-hidden="true"></span>` : now ? ic("eq", 22) : i + 1}</span><span class="qt"><b>${title}</b><small>${a}${now ? ` · ${t("nowPlayingLower")}` : ""}</small></span></button>
      ${now ? "" : html`<button type="button" class="rm" data-act="qdel" data-i="${i}" aria-label="${t("takeOutOfQueue", { title })}">${ic("close", 22)}</button>`}</div>`);
  }
  const more =
    to < items.length
      ? html`<button type="button" class="crumb" data-act="qmore" style="align-self:center">${t("showMore")}</button>`
      : "";
  return html`${head}<div class="pb scroll" role="list" style="gap:6px">${rows}${more}</div>`;
}

async function loadQueue(page: MusicPage): Promise<void> {
  const q = page.q;
  if (!q?.coord) return;
  try {
    const r = await ws(page, {
      type: "call_service",
      domain: "sonos",
      service: "get_queue",
      service_data: {},
      target: { entity_id: q.coord },
      return_response: true,
    });
    const items = list(yaml(yaml(r).response)[q.coord]).filter(isYaml);
    if (page.q === q) {
      q.items = items;
      q.loading = false;
      q.error = false;
      page.render(true);
    }
  } catch (e) {
    warn("music: the queue could not be read", e);
    if (page.q === q) {
      q.loading = false;
      q.error = true;
      page.render(true);
    }
  }
}

/** What a tap in the queue does. */
export const QUEUE_ACTIONS: Actions = {
  queue: (page, d, md) => {
    page.q = { coord: unitAt(md, d.g)?.coord, items: [], loading: true, n: 60 };
    void loadQueue(page);
    if (page.compact) page.layer = "queue";
    else page.sheet = "queue";
    page.render(true);
  },
  qback: (page) => {
    if (page.compact) page.layer = "now";
    else page.sheet = "now";
    page.render(true);
  },
  qreload: (page) => {
    if (page.q) {
      page.q.error = false;
      page.q.loading = true;
    }
    void loadQueue(page);
    page.render(true);
  },
  qmore: (page) => {
    if (page.q) page.q.n = (page.q.n || 60) + 60;
    page.render(true);
  },
  qplay: (page, d) => {
    const c = page.q?.coord;
    const i = Number(d.i);
    const k = `q:${d.i ?? ""}`;
    pend(page, k, (m) => m.groups.find((x) => x.coord === c)?.qpos === i + 1, { ms: 10000 });
    page.render(true);
    void call(page, "sonos", "play_queue", { entity_id: c, queue_position: i }).then((y) => {
      if (!y) {
        unpend(page, k);
        return;
      }
      setTimeout(() => void loadQueue(page), 800);
    });
  },
  qdel: (page, d) => {
    const q = page.q;
    const i = Number(d.i);
    void call(page, "sonos", "remove_from_queue", {
      entity_id: q?.coord,
      queue_position: i,
    }).then((y) => {
      if (!y || !q) return;
      q.items.splice(i, 1);
      page.render(true);
      setTimeout(() => void loadQueue(page), 1200);
    });
  },
};
