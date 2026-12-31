/**
 * What a tap on a control of the Music page does. Each control names its action in `data-act`,
 * with what it acts on in its other data; each part of the page handles its own actions.
 *
 * @packageDocumentation
 */

import type { Hass } from "../../core/hass.ts";
import type { MusicModel } from "../../model/music.ts";
import { COMMAND_ACTIONS } from "./commands.ts";
import { NOW_ACTIONS } from "./now.ts";
import type { MusicPage } from "./page.ts";
import { PLAY_ACTIONS } from "./play.ts";
import { QUEUE_ACTIONS } from "./queue.ts";
import { ROOM_ACTIONS } from "./rooms.ts";
import { SPEAKER_ACTIONS } from "./speakers.ts";
import { SPOTIFY_ACTIONS } from "./spotify.ts";

/** What a control does, given its data, the page's model as drawn and Home Assistant. */
export type Action = (page: MusicPage, d: DOMStringMap, md: MusicModel, h: Hass) => void;

/** Actions by their name in `data-act`. */
export type Actions = Readonly<Record<string, Action>>;

// a Map, so a name such as "constructor" finds nothing
const ACTIONS = new Map<string, Action>(
  Object.entries({
    home: (page: MusicPage) => {
      page._home();
    },
    ...ROOM_ACTIONS,
    ...COMMAND_ACTIONS,
    ...NOW_ACTIONS,
    ...SPEAKER_ACTIONS,
    ...QUEUE_ACTIONS,
    ...PLAY_ACTIONS,
    ...SPOTIFY_ACTIONS,
  }),
);

/** Does what a tap on the control with the action `a` and the data `d` does. */
export function act(page: MusicPage, a: string, d: DOMStringMap): void {
  const md = page.md;
  const h = page._h;
  if (!md || !h) return;
  ACTIONS.get(a)?.(page, d, md, h);
}
