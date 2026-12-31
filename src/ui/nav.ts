/**
 * Where one is, the open room and the open window, as part of the address
 * (`#hv-room=<id>&hv-window=<key>`), beside whatever else the address holds:
 * the back button steps out of them, and coming back to the dashboard from another page opens them
 * again, as the dashboard may have been built anew meanwhile.
 *
 * A window that can be opened again by name has a key: `window:<name>[:<tab>]`, `ev:<tab>`,
 * `device:<entity>`, `history:<entity>`, `motion:<entity>`, `climate:<entity>[:<tab>]`,
 * `scenes:<room>`, `lights:<room>`, `warnings`; any other window closes on the way back.
 *
 * @packageDocumentation
 */

import { isYaml, num } from "../core/values.ts";
import type { HouseView } from "./card.ts";

/** The address's key for the open room. */
export const ROOM = "hv-room";

/** The address's key for the open window. */
export const WINDOW = "hv-window";

/** Whether the card has drawn its house yet: its parts exist only from then on. */
function built(card: HouseView): boolean {
  return "_card" in card;
}

/** Where one is in the house, the open room and the open window, as part of the address. */
export class Address {
  readonly #house: HouseView;
  #queued = false;
  #going = false;
  #again = false;
  #skip: string | null = null;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** The room and the window the address names. */
  #parse(): { room: string | null; window: string | null } {
    const p = new URLSearchParams(location.hash.slice(1));
    return { room: p.get(ROOM), window: p.get(WINDOW) };
  }

  /** Puts the open room and window in the address once the steps of this tap are done. */
  syncSoon(): void {
    // the steps of one tap become one
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      this.sync();
    });
  }

  /**
   * Puts the open room and window in the address: a step of the browser's history for each one
   * deeper, and back through the steps this card added for each one out.
   */
  sync(): void {
    const h = this.#house;
    if (!built(h) || !h.isConnected) return;
    // history.go() lands later: one more step meanwhile would count from where that starts, and
    // the two together could go back past what this card added, out of the dashboard
    if (this.#going) {
      this.#again = true;
      return;
    }
    const room = h.rooms.current?.id ?? null;
    const sheet = h.windows.el ? h.windows.key : null;
    // the address may hold more than this card's part: another card's, or the browser's own
    const p = new URLSearchParams(location.hash.slice(1));
    p.delete(ROOM);
    p.delete(WINDOW);
    if (room) p.set(ROOM, room);
    if (sheet) p.set(WINDOW, sheet);
    const want = p.toString();
    if (want === location.hash.slice(1)) return;
    const url = location.href.replace(/#.*/s, "") + (want ? `#${want}` : "");
    const hs: unknown = history.state;
    const ours = isYaml(hs) && !!hs.hv;
    const d = ours ? (num(hs.hvN) ?? 0) : 0;
    const d2 = (room ? 1 : 0) + (sheet ? 1 + h.windows.stack.length : 0);
    if (ours && d2 < d) {
      // out of what this card opened: the steps it added are taken back
      this.#skip = url;
      this.#going = true;
      history.go(d2 - d);
      return;
    }
    if (d2 > d) {
      history.pushState({ hv: 1, hvN: d2 }, "", url);
      return;
    }
    // another room or window at the same depth, or under a dialog of Home Assistant's
    history.replaceState(ours ? { hv: 1, hvN: d2 } : hs, "", url);
  }

  /** Follows the browser's back and forward buttons, or lands where this card's way back went. */
  onPop(): void {
    const u = this.#skip;
    if (u) {
      this.#skip = null;
      this.#going = false;
      if (location.href !== u) history.replaceState(history.state, "", u);
      if (this.#again) {
        this.#again = false;
        this.sync();
      }
      return;
    }
    this.follow(false);
  }

  /** Follows Home Assistant's own navigation, on this dashboard's own page. */
  onNavigate(): void {
    // a link or a notification's tap sets a new address with no popstate
    if (location.pathname === this.#house._page && !this.#going) this.follow(false);
  }

  /** Opens the room and the window the address names, and closes those it does not. */
  follow(quiet: boolean): void {
    const h = this.#house;
    if (!h.rooms.list || !built(h)) return;
    const { room: id, window: sheet } = this.#parse();
    const r = id ? h.rooms.list.find((x) => x.id === id) : undefined;
    if (r && h.rooms.current !== r) {
      h.windows.close();
      h.controls.close();
      if (h.rooms.current) h.rooms.close();
      h.rooms.open(r, quiet);
    } else if (!r && h.rooms.current) {
      h.windows.close();
      h.rooms.leave();
    }
    const open = h.windows.el ? h.windows.key : null;
    if (sheet && sheet !== open) this.open(sheet);
    else if (!sheet && h.windows.el && h.windows.key) h.windows.close();
  }

  /** Opens the window a key of the address names; a key it cannot open opens nothing. */
  open(k: string): void {
    const h = this.#house;
    const i = k.indexOf(":");
    const t = i < 0 ? k : k.slice(0, i);
    const a = i < 0 ? "" : k.slice(i + 1);
    if (t === "window") {
      const j = a.indexOf(":");
      const w = j < 0 ? a : a.slice(0, j);
      if (h._config.windows[w]) {
        void h.windows.openNamed(w, null, j < 0 ? undefined : a.slice(j + 1));
        return;
      }
    }
    if (t === "ev" && h._config.ev) {
      void h.ev.sheet(a === "charger" ? a : +a);
      return;
    }
    if (t === "device" && h._hass?.states[a]) {
      h.device.open(a);
      return;
    }
    if (t === "history" && h._hass?.states[a]) {
      const it = h.markers.itemOf(a);
      if (it?.history) void h.windows.openHistory(a, it, it.tap_action?.action === "turn-on");
      else h.device.open(a);
      return;
    }
    if (t === "motion") {
      const m = h.markers.motions.find((x) =>
        [x.mo.occupancy, ...x.mo.sensors.map((y) => y.entity)].includes(a),
      );
      if (m) {
        void h.windows.openMotion(m.mo);
        return;
      }
    }
    if (t === "climate") {
      const [id, tb] = a.split(":");
      const m = h.markers.climates.find(
        (x) => x.it.climate[0] === id || x.it.temperature[0] === id,
      );
      if (m) {
        void h.windows.openClimate(m.it, tb);
        return;
      }
    }
    if (t === "scenes") {
      const r = h.covers.chips.find((x) => x.id === a);
      if (r) {
        h.covers.sceneSheet(r);
        return;
      }
    }
    if (t === "lights") {
      const r = h.rooms.list?.find((x) => x.id === a);
      if (r) {
        void h.rooms.openLights(r);
        return;
      }
    }
    if (t === "warnings" && h.warnings.list.length) h.warnings.sheet();
  }
}
