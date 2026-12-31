/**
 * Commands on their way. The control pressed shows that its command is on its way until what it
 * asked for has happened, as a Sonos room or Spotify can take seconds. If nothing happens in time,
 * it goes back and a message says so.
 *
 * @packageDocumentation
 */

import { nothing } from "lit";
import { or } from "../../core/values.ts";
import type { MusicModel } from "../../model/music.ts";
import { snack } from "./dialogs.ts";
import type { MusicPage } from "./page.ts";

/** Something on its way: a command sent, until what it asked for has happened. */
export interface Busy {
  readonly t0: number;
  readonly until: ((md: MusicModel) => unknown) | null;
  /** What a play/pause button will be. */
  readonly want: boolean | null;
  readonly ms: number;
  /** What the snackbar says when it does not happen in time. */
  readonly fail: string | null;
  readonly label: string | null;
}

/** A control's look while its command is on its way. */
export interface BusyMark {
  /** A class to add. */
  readonly c: string;
  readonly busy: "true" | typeof nothing;
  readonly bk: string | typeof nothing;
  readonly b: Busy | null;
}

/** Marks `key` as on its way until `until` holds, or `ms` went by. */
export function pend(
  page: MusicPage,
  key: string,
  until: ((md: MusicModel) => unknown) | null,
  {
    want = null,
    ms = 20000,
    fail = null,
    label = null,
  }: { want?: boolean | null; ms?: number; fail?: string | null; label?: string | null } = {},
): void {
  (page.busy ??= new Map()).set(key, { t0: Date.now(), until, want, ms, fail, label });
}

/** Ends what `key` waits for, and redraws when it was on its way. */
export function unpend(page: MusicPage, key: string): void {
  if (page.busy?.delete(key)) page.render(true);
}

/** How the control of `key` looks: busy while its command is on its way. */
export function mark(page: MusicPage, key: string): BusyMark {
  const b = page.busy?.get(key);
  return b
    ? { c: " busy", busy: "true", bk: key, b }
    : { c: "", busy: nothing, bk: nothing, b: null };
}

/** Ends what has happened in `md`, and what took too long, with its message. */
export function settle(page: MusicPage, md: MusicModel): void {
  const busy = page.busy;
  if (!busy) return;
  for (const [k, b] of busy) {
    let done: boolean;
    try {
      done = !!b.until?.(md);
    } catch {
      done = true;
    }
    if (done) busy.delete(k);
    else if (Date.now() - b.t0 > b.ms) {
      busy.delete(k);
      if (b.fail) snack(page, b.fail, "", null, 8000);
    }
  }
}

/** Music on its way to this room or the stereo: its name. */
export function startingIn(page: MusicPage, id: string): string | null {
  if (id === "stereo" && page.stTry?.phase === "starting")
    return page.started?.coord === "stereo" ? or(page.started.what, "music") : "music";
  const s = page.started;
  return s?.coord === id && page.busy?.has(s.key) ? or(s.what, "music") : null;
}
