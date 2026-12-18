/**
 * The warnings: the list at the side of the card, its badge when folded, the pins on the house, a
 * room's warnings in its panel, the colour of the markers warned about, and the motion sensors'
 * markers.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { strings, type Yaml } from "../core/values.ts";
import {
  excluded,
  levelOf,
  nextDue,
  pinGroups,
  referenced,
  roomWarnings,
  warnings,
  warnLevels,
  warningsChanged,
  type Warning,
} from "../model/warnings.ts";
import { motionState } from "../model/motion.ts";
import { HouseViewCard } from "./card.ts";
import { keepPlace } from "./fit.ts";
import { add, paint } from "./lit.ts";

const FOLD = html`<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M7.4 15.4 12 10.8l4.6 4.6L18 14l-6-6-6 6z"/></svg>`;

function haIcon(host: HTMLElement, icon: string): boolean {
  if (!customElements.get("ha-icon")) return false;
  const i = document.createElement("ha-icon");
  i.setAttribute("icon", icon);
  host.appendChild(i);
  return true;
}

/** The element, or undefined while the card is not built yet. */
function built<E extends Element>(el: E): E | undefined {
  return el;
}

/** Opens what a warning asks for: its bins, its done switch, or what it is about. */
function openWarning(card: HouseViewCard, w: Warning): void {
  if (w.waste) card._wasteSheet(w.waste);
  else if (w.done) card._doneSheet(w);
  else card._warnOpen(w);
}

function button(className: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  return b;
}

const methods: Pick<
  HouseViewCard,
  | "_warnCfg"
  | "_referenced"
  | "_excluded"
  | "_warnings"
  | "_warnBtn"
  | "_warnOpen"
  | "_doneSheet"
  | "_markWarn"
  | "_renderRoomWarn"
  | "_renderRoomWarn0"
  | "_renderWarnings"
  | "_warnSheet"
  | "_renderMotion"
> &
  ThisType<HouseViewCard> = {
  _warnCfg(): Yaml {
    const w = this._config.warnings;
    return {
      rules: w.rules,
      un: { enabled: !!w.offline, ...(w.offline || {}) },
      bat: {
        enabled: !!w.battery,
        threshold: w.battery ? w.battery.below : 20,
        ...(w.battery || {}),
      },
      missing: w.missing,
      placed: w.placed,
    };
  },

  _referenced() {
    this._refs ??= referenced(this._config, this._ids);
    return this._refs;
  },

  _excluded(id, o) {
    const h = this._hass;
    return h ? excluded(h, id, o) : false;
  },

  _warnings() {
    const hass = this._hass;
    if (!hass) return [];
    this._since ??= new Map();
    return warnings({
      hass,
      config: this._config,
      now: Date.now(),
      referenced: () => this._referenced(),
      icon: (name) => this._ic(name),
      wasteState: (it) => this._wasteState(it),
      seasonal: (id) => this._seasonal(id),
      devUses: (dev) => this._devUses(dev),
      itemName: (it) => this._itemName(it),
      since: this._since,
      due: this._wDue ?? [],
    });
  },

  _warnBtn(w) {
    const b = button(w.crit ? "crit" : w.off ? "off" : "");
    haIcon(b, w.icon);
    const t = document.createElement("span");
    t.className = "txt";
    t.textContent = w.text;
    b.append(t);
    b.title = w.text;
    b.addEventListener("click", () => {
      // Cut short in the list at the side: the list of all shows it whole.
      if (b.parentElement === this._warn && t.scrollWidth > t.clientWidth + 1) {
        this._warnSheet();
        return;
      }
      openWarning(this, w);
    });
    return b;
  },

  // A warning opens its whole device, as one value of many being off says little, unless the
  // rule has a tap_action or the entity has no device.
  _warnOpen(w) {
    const id = w.id;
    const dev = id ? this._hass?.entities?.[id]?.device_id : undefined;
    if (w.tap_action) {
      this._runAction(this, id, w.window ? { window: w.window } : {}, w.tap_action, "tap");
      return;
    }
    if (w.window) {
      this._drill();
      void this._openWindow(w.window, id);
      return;
    }
    if (!dev || !id) {
      this._moreInfo(id);
      return;
    }
    this._drill();
    this._openDevice(id);
  },

  _doneSheet(w) {
    const body = this._sheet(w.text.replace(/ ✓$/, ""));
    const on = !!w.doneState;
    const b = button("donebtn" + (on ? " on" : ""));
    this._icon(b, this._ic(on ? "undo" : "mark_done"));
    const l = document.createElement("span");
    l.textContent = on ? "Not done after all" : "Mark as done";
    b.appendChild(l);
    b.addEventListener("click", () => {
      this._ok(b);
      this._svc("input_boolean", on ? "turn_off" : "turn_on", { entity_id: w.done });
      setTimeout(() => {
        this._closeSheet();
      }, 700);
    });
    const more = button("room");
    more.textContent = "Details ›";
    more.addEventListener("click", () => {
      this._warnOpen(w);
    });
    body.append(b, more);
  },

  // Grey warnings leave the markers as they are: a marker shows unavailable itself.
  _markWarn(list) {
    const levels = warnLevels(this._hass, list);
    for (const { el } of this._els) {
      const it = el._hv;
      const v = it ? levelOf(this._hass, levels, this._itemIds(it)) : 0;
      el.classList.toggle("wr", v === 2);
      el.classList.toggle("wy", v === 1);
    }
  },

  _renderRoomWarn(all) {
    const k = keepPlace(() => this._rpanel?.querySelector(".rwarn"));
    this._renderRoomWarn0(all);
    k();
  },

  _renderRoomWarn0(given) {
    const all = given ?? this._warnList;
    const r = this._roomOpen;
    const box = this._rpanel?.querySelector(".rwarn");
    if (!r || !box) return;
    const list = roomWarnings(this._hass, all, strings(r.area), this._roomShown);
    const key = JSON.stringify(list.map((w) => [w.text, w.crit, w.off]));
    if (key === this._rwKey) return;
    this._rwKey = key;
    box.textContent = "";
    if (!list.length) return;
    add(box, html`<h4>${list.length === 1 ? "Warning" : `Warnings (${String(list.length)})`}</h4>`);
    const g = document.createElement("div");
    g.className = "warnall";
    g.append(...list.map((w) => this._warnBtn(w)));
    box.appendChild(g);
  },

  // Only on a change that can matter: Home Assistant gives a new state object only to an entity
  // that changed. What turns with time alone sets a timer for the moment it turns.
  _renderWarnings() {
    const warn = built(this._warn);
    if (!warn) return;
    const st = this._hass?.states ?? {};
    const prev = this._wPrev;
    if (this._wIdsOf !== this._ids) {
      this._wIdsOf = this._ids;
      this._wUsed = new Set(this._ids);
    }
    const go =
      !prev ||
      this._warnKey === undefined ||
      this._wDueHit ||
      warningsChanged(st, prev, this._wUsed);
    this._wPrev = st;
    this._wDueHit = false;
    if (!go) return;
    const due: number[] = [];
    this._wDue = due;
    const list = this._warnings();
    const key = JSON.stringify(list);
    const u = this._config.ui.warnings;
    this._markWarn(list);
    this._renderRoomWarn(list);
    clearTimeout(this._wtT);
    const now = Date.now();
    const next = nextDue(due, now);
    if (Number.isFinite(next))
      this._wtT = setTimeout(
        () => {
          this._wDueHit = true;
          this._renderWarnings();
        },
        Math.min(next - now + 50, 2 ** 31 - 1),
      );
    if (key === this._warnKey) return;
    // A warning that was not there before opens a folded list again.
    const before = new Set(this._warnList.map((w) => w.text));
    if (list.some((w) => !before.has(w.text))) this._warnFold = undefined;
    this._warnKey = key;
    this._warnList = list;
    const folded =
      u.collapse === "open"
        ? (this._warnFold ?? false)
        : !!this._compact || (this._warnFold ?? u.collapse === "closed");
    warn.classList.toggle("folded", folded);
    const max = u.max;
    warn.replaceChildren(...(folded ? [] : list.slice(0, max).map((w) => this._warnBtn(w))));
    if (list.length && folded) {
      // One badge: a phone opens the list of all, a tablet unfolds it.
      const b = button(
        "wbadge " + (list.some((w) => w.crit) ? "crit" : list.every((w) => w.off) ? "off" : ""),
      );
      b.setAttribute("aria-label", `${String(list.length)} warnings`);
      b.title = list.map((w) => w.text).join("\n");
      if (!haIcon(b, this._ic("warnings"))) b.append("!");
      const c = document.createElement("span");
      c.className = "cnt";
      c.textContent = String(list.length);
      b.appendChild(c);
      b.addEventListener("click", () => {
        if (this._compact) this._warnSheet();
        else {
          this._warnFold = false;
          this._warnKey = undefined;
          this._wt = 0;
          this._renderWarnings();
        }
      });
      warn.appendChild(b);
    }
    if (!folded && list.length > max) {
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = `+${String(list.length - max)} more`;
      more.addEventListener("click", () => {
        this._warnSheet();
      });
      warn.appendChild(more);
    }
    if (!folded && list.length) {
      const f = button("wfold");
      f.setAttribute("aria-label", "Fold warnings");
      f.title = "Fold";
      paint(f, FOLD);
      f.addEventListener("click", () => {
        this._warnFold = true;
        this._warnKey = undefined;
        this._wt = 0;
        this._renderWarnings();
      });
      warn.appendChild(f);
    }
    // One pin per place; several warnings at one place share it. Only a pin that asks for
    // something is a button, and pulses; the others let a tap through to the room.
    for (const p of this._wpins) p.remove();
    this._wpins = pinGroups(list).map(({ at, ws }) => {
      const [w] = ws;
      const crit = ws.some((x) => x.crit);
      const off = ws.every((x) => x.off);
      const un = ws.every((x) => x.un);
      const act = ws.some((x) => !!x.done || !!x.waste);
      const b = act ? button("") : document.createElement("div");
      b.className =
        "wpin" +
        (crit ? " crit" : off ? " off" : "") +
        (act ? "" : " ind") +
        (this._mode !== undefined && this._pinTabs.has(this._mode) ? " vis" : "");
      this._at(b, at);
      b.title = ws.map((x) => x.text).join("\n");
      if (!haIcon(b, !act && un ? this._ic("offline") : w.icon)) b.textContent = "!";
      if (ws.length > 1) {
        const n = document.createElement("span");
        n.className = "pcnt";
        n.textContent = String(ws.length);
        b.appendChild(n);
      }
      if (act)
        b.addEventListener("click", () => {
          if (ws.length === 1) {
            openWarning(this, w);
            return;
          }
          const body = this._sheet(`Here (${String(ws.length)})`);
          const g = document.createElement("div");
          g.className = "warnall";
          g.append(...ws.map((x) => this._warnBtn(x)));
          body.appendChild(g);
        });
      this._world.appendChild(b);
      return b;
    });
  },

  _warnSheet() {
    const body = this._sheet(`Warnings (${String(this._warnList.length)})`, "warnings");
    const g = document.createElement("div");
    g.className = "warnall";
    g.append(...this._warnList.map((w: Warning) => this._warnBtn(w)));
    body.appendChild(g);
  },

  _renderMotion() {
    const hass = this._hass;
    if (!hass) return;
    const now = Date.now();
    for (const { mo, el, t } of this._motEls) {
      const s = motionState(mo, hass, now);
      el.classList.toggle("occ", s.occ);
      el.classList.toggle("mov", s.mov);
      el.classList.toggle("unavailable", s.unavailable);
      if (t.textContent !== s.text) t.textContent = s.text;
      el.title = this._itemName(mo);
    }
  },
};

Object.assign(HouseViewCard.prototype, methods);
