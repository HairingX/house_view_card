/**
 * What this tablet keeps between visits of the Music page: in localStorage, as JSON; a private
 * window keeps nothing.
 *
 * @packageDocumentation
 */

import { parseCtx, parseSleep, type CtxEntry } from "../../model/music-play.ts";

/** A value kept, by its key. */
export const store = {
  get(k: string): unknown {
    try {
      const v = localStorage.getItem("house-music:" + k);
      return v === null ? undefined : (JSON.parse(v) as unknown);
    } catch {
      return undefined;
    }
  },
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem("house-music:" + k, JSON.stringify(v));
    } catch {
      // a private window: nothing is kept
    }
  },
};

/** What was started here in each room. */
export function storedCtx(): Record<string, CtxEntry> {
  return parseCtx(store.get("ctx"));
}

/** When each room's sleep timer ends. */
export function storedSleep(): Record<string, number> {
  return parseSleep(store.get("sleep"));
}

/** When a room's sleep timer ends, while it runs. */
export function sleepEnd(coord: string): number | null {
  const t = storedSleep()[coord];
  return t && t > Date.now() ? t : null;
}
