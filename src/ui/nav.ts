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
import { HouseView } from "./card.ts";

/** The address's key for the open room. */
export const ROOM = "hv-room";

/** The address's key for the open window. */
export const WINDOW = "hv-window";

/** Whether the card has drawn its house yet: its parts exist only from then on. */
function built(card: HouseView): boolean {
  return "_card" in card;
}

type Methods = Pick<
  HouseView,
  "_navParse" | "_navSoon" | "_syncNav" | "_onPop" | "_onNavigate" | "_fromUrl" | "_openKey"
>;

const methods: Methods & ThisType<HouseView> = {
  _navParse() {
    const p = new URLSearchParams(location.hash.slice(1));
    return { room: p.get(ROOM), sheet: p.get(WINDOW) };
  },

  // the steps of one tap become one
  _navSoon() {
    if (this._navQ) return;
    this._navQ = true;
    queueMicrotask(() => {
      this._navQ = false;
      this._syncNav();
    });
  },

  _syncNav() {
    if (!built(this) || !this.isConnected) return;
    // history.go() lands later: one more step meanwhile would count from where that starts, and
    // the two together could go back past what this card added, out of the dashboard
    if (this._navGoing) {
      this._navAgain = true;
      return;
    }
    const room = this.rooms.current?.id ?? null;
    const sheet = this._sheetEl ? this._sheetKey : null;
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
    const d2 = (room ? 1 : 0) + (sheet ? 1 + this._sheetStack.length : 0);
    if (ours && d2 < d) {
      // out of what this card opened: the steps it added are taken back
      this._popSkip = url;
      this._navGoing = true;
      history.go(d2 - d);
      return;
    }
    if (d2 > d) {
      history.pushState({ hv: 1, hvN: d2 }, "", url);
      return;
    }
    // another room or window at the same depth, or under a dialog of Home Assistant's
    history.replaceState(ours ? { hv: 1, hvN: d2 } : hs, "", url);
  },

  _onPop() {
    const u = this._popSkip;
    if (u) {
      this._popSkip = null;
      this._navGoing = false;
      if (location.href !== u) history.replaceState(history.state, "", u);
      if (this._navAgain) {
        this._navAgain = false;
        this._syncNav();
      }
      return;
    }
    this._fromUrl(false);
  },

  // Home Assistant's own navigation (a link, a notification's tap) sets a new address with no
  // popstate: on this dashboard's own page, the room and the window in it open
  _onNavigate() {
    if (location.pathname === this._page && !this._navGoing) this._fromUrl(false);
  },

  _fromUrl(quiet) {
    if (!this.rooms.list || !built(this)) return;
    const { room: id, sheet } = this._navParse();
    const r = id ? this.rooms.list.find((x) => x.id === id) : undefined;
    if (r && this.rooms.current !== r) {
      this._closeSheet();
      this.controls.close();
      if (this.rooms.current) this.rooms.close();
      this.rooms.open(r, quiet);
    } else if (!r && this.rooms.current) {
      this._closeSheet();
      this.rooms.leave();
    }
    if (sheet && sheet !== (this._sheetEl ? this._sheetKey : null)) this._openKey(sheet);
    else if (!sheet && this._sheetEl && this._sheetKey) this._closeSheet();
  },

  _openKey(k) {
    const i = k.indexOf(":");
    const t = i < 0 ? k : k.slice(0, i);
    const a = i < 0 ? "" : k.slice(i + 1);
    if (t === "window") {
      const j = a.indexOf(":");
      const w = j < 0 ? a : a.slice(0, j);
      if (this._config.windows[w]) {
        void this._openWindow(w, null, j < 0 ? undefined : a.slice(j + 1));
        return;
      }
    }
    if (t === "ev" && this._config.ev) {
      void this.ev.sheet(a === "charger" ? a : +a);
      return;
    }
    if (t === "device" && this._hass?.states[a]) {
      this.device.open(a);
      return;
    }
    if (t === "history" && this._hass?.states[a]) {
      const it = this.markers.itemOf(a);
      if (it?.history) void this._openHistory(a, it, it.tap_action?.action === "turn-on");
      else this.device.open(a);
      return;
    }
    if (t === "motion") {
      const m = this.markers.motions.find((x) =>
        [x.mo.occupancy, ...x.mo.sensors.map((y) => y.entity)].includes(a),
      );
      if (m) {
        void this._openMotion(m.mo);
        return;
      }
    }
    if (t === "climate") {
      const [id, tb] = a.split(":");
      const m = this.markers.climates.find(
        (x) => x.it.climate[0] === id || x.it.temperature[0] === id,
      );
      if (m) {
        void this._openClimate(m.it, tb);
        return;
      }
    }
    if (t === "scenes") {
      const r = this.covers.chips.find((x) => x.id === a);
      if (r) {
        this.covers.sceneSheet(r);
        return;
      }
    }
    if (t === "lights") {
      const r = this.rooms.list?.find((x) => x.id === a);
      if (r) {
        void this.rooms.openLights(r);
        return;
      }
    }
    if (t === "warnings" && this.warnings.list.length) this.warnings.sheet();
  },
};

Object.assign(HouseView.prototype, methods);
