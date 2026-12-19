/**
 * What Spotify plays through: Music Assistant or Sonos, as this tablet chose and the configuration
 * allows, and which speakers are places to play.
 *
 * @packageDocumentation
 */

import { isLive } from "../../core/hass.ts";
import type { Unit } from "../../model/music.ts";
import type { MusicPage } from "./page.ts";
import { store } from "./store.ts";

/** Music Assistant or Sonos: the choice on this tablet (Play through), else the first allowed. */
export function via(page: MusicPage): string {
  const pt = page.m.play_through;
  const v = store.get("via");
  return [...pt.filter((x) => x === v), ...pt, "sonos"].slice(0, 1).join("");
}

/** Whether Spotify may play through Sonos. */
export function sonosOk(page: MusicPage): boolean {
  return page.m.play_through.includes("sonos");
}

/** A player's Music Assistant player, when Music Assistant is chosen and answers. */
export function maUse(page: MusicPage, id: string): string | null {
  const x = page.m.ma?.[id];
  return via(page) === "assistant" && x && isLive(page._h?.states[x]) ? x : null;
}

/** Whether a speaker is a card, a place to play; else it shows only while it plays. */
export function spkCard(page: MusicPage, u: Unit): boolean {
  return !!u.maId && (!!u.ma || !!maUse(page, u.id));
}
