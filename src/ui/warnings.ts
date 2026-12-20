/**
 * The warnings: the list at the side of the card, its badge when folded, the pins on the house, a
 * room's warnings in its panel, and the colour of the markers warned about.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import type { Hass } from "../core/hass.ts";
import { strings } from "../core/values.ts";
import {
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
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import { keepPlace } from "./fit.ts";
import { add, paint } from "./lit.ts";
import { t } from "../core/i18n.ts";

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

function button(className: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  return b;
}

/** The house's warnings: the list at the side, the pins on the house, and a room's own. */
export class Warnings {
  readonly #house: HouseView;
  #list: Warning[] = [];
  #key: string | undefined;
  #fold: boolean | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #prev: Hass["states"] | undefined;
  #idsOf: unknown;
  #used = new Set<string>();
  #due: number[] = [];
  #dueHit = false;
  #pins: HTMLElement[] = [];
  #since = new Map<string, number>();
  #refs: string[] | null = null;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** The warnings the list shows, as last drawn. */
  get list(): readonly Warning[] {
    return this.#list;
  }

  /** The pins on the house, as last drawn. */
  get pins(): readonly HTMLElement[] {
    return this.#pins;
  }

  /** The entities the card shows, which a rule's `missing: true` looks for; worked out once. */
  referenced(): string[] {
    const h = this.#house;
    this.#refs ??= referenced(h._config, h._ids);
    return this.#refs;
  }

  /** Has the entities the card shows worked out again on their next use. */
  stale(): void {
    this.#refs = null;
  }

  /** The warnings Home Assistant's state gives now; none without Home Assistant. */
  collect(): Warning[] {
    const h = this.#house;
    const hass = h._hass;
    if (!hass) return [];
    return warnings({
      hass,
      config: h._config,
      now: Date.now(),
      referenced: () => this.referenced(),
      icon: (name) => h.icons.of(name),
      wasteState: (it) => h.waste.state(it),
      seasonal: (id) => h.rooms.seasonal(id),
      devUses: (dev) => h.markers.deviceUses(dev),
      itemName: (it) => h.markers.name(it),
      since: this.#since,
      due: this.#due,
    });
  }

  /** A warning's button, which opens what it asks for. */
  button(w: Warning): HTMLButtonElement {
    const b = button(w.crit ? "crit" : w.off ? "off" : "");
    haIcon(b, w.icon);
    const t = document.createElement("span");
    t.className = "txt";
    t.textContent = w.text;
    b.append(t);
    b.title = w.text;
    b.addEventListener("click", () => {
      // Cut short in the list at the side: the list of all shows it whole.
      if (b.parentElement === this.#house._warn && t.scrollWidth > t.clientWidth + 1) {
        this.sheet();
        return;
      }
      this.#act(w);
    });
    return b;
  }

  /** Opens what a warning asks for: its bins, its done switch, or what it is about. */
  #act(w: Warning): void {
    if (w.waste) this.#house.waste.open(w.waste);
    else if (w.done) this.done(w);
    else this.open(w);
  }

  /**
   * Opens what a warning is about: its tap action, its window, its device, or Home Assistant's
   * dialog of its entity.
   */
  open(w: Warning): void {
    // A warning opens its whole device, as one value of many being off says little, unless the
    // rule has a tap_action or the entity has no device.
    const h = this.#house;
    const id = w.id;
    const dev = id ? h._hass?.entities?.[id]?.device_id : undefined;
    if (w.tap_action) {
      h.markers.run(h, id, w.window ? { window: w.window } : {}, w.tap_action, "tap");
      return;
    }
    if (w.window) {
      h.windows.drill();
      void h.windows.openNamed(w.window, id);
      return;
    }
    if (!dev || !id) {
      h._moreInfo(id);
      return;
    }
    h.windows.drill();
    h.device.open(id);
  }

  /** Opens the window of a warning with a done switch: mark it done, or undo that. */
  done(w: Warning): void {
    const h = this.#house;
    const body = h.windows.open(w.text.replace(/ ✓$/, ""));
    const on = !!w.doneState;
    const b = button("donebtn" + (on ? " on" : ""));
    h.icons.draw(b, h.icons.of(on ? "undo" : "mark_done"));
    const l = document.createElement("span");
    l.textContent = on ? t("notDone") : t("markDone");
    b.appendChild(l);
    b.addEventListener("click", () => {
      answer(h, b);
      h._svc("input_boolean", on ? "turn_off" : "turn_on", { entity_id: w.done });
      setTimeout(() => {
        h.windows.close();
      }, 700);
    });
    const more = button("room");
    more.textContent = t("details");
    more.addEventListener("click", () => {
      this.open(w);
    });
    body.append(b, more);
  }

  // Grey warnings leave the markers as they are: a marker shows unavailable itself.
  #mark(list: readonly Warning[]): void {
    const h = this.#house;
    const levels = warnLevels(h._hass, list);
    for (const { el } of h._els) {
      const it = el._hv;
      const v = it ? levelOf(h._hass, levels, h.rooms.itemIds(it)) : 0;
      el.classList.toggle("wr", v === 2);
      el.classList.toggle("wy", v === 1);
    }
  }

  /** Lists the open room's warnings in its panel, from the given list or the one last drawn. */
  room(all?: readonly Warning[]): void {
    const rooms = this.#house.rooms;
    const k = keepPlace(() => rooms.panel.el?.querySelector(".rwarn"));
    this.#room(all ?? this.#list);
    k();
  }

  #room(all: readonly Warning[]): void {
    const rooms = this.#house.rooms;
    const r = rooms.current;
    const box = rooms.panel.el?.querySelector(".rwarn");
    if (!r || !box) return;
    const list = roomWarnings(this.#house._hass, all, strings(r.area), rooms.shown);
    const key = JSON.stringify(list.map((w) => [w.text, w.crit, w.off]));
    if (key === rooms.panel.warnKey) return;
    rooms.panel.warnKey = key;
    box.textContent = "";
    if (!list.length) return;
    add(
      box,
      html`<h4>${list.length === 1 ? t("warning") : t("warningsCount", { n: list.length })}</h4>`,
    );
    const g = document.createElement("div");
    g.className = "warnall";
    g.append(...list.map((w) => this.button(w)));
    box.appendChild(g);
  }

  /** Draws the warnings again, even where nothing they read has changed. */
  redraw(): void {
    this.#key = undefined;
    this.render();
  }

  /**
   * Draws the warnings: the list or its badge, the pins, the open room's and the markers' colours;
   * and sets a timer for when a rule's time comes.
   */
  render(): void {
    // Only on a change that can matter: Home Assistant gives a new state object only to an entity
    // that changed. What turns with time alone sets a timer for the moment it turns.
    const h = this.#house;
    const warn = built(h._warn);
    if (!warn) return;
    const st = h._hass?.states ?? {};
    const prev = this.#prev;
    if (this.#idsOf !== h._ids) {
      this.#idsOf = h._ids;
      this.#used = new Set(h._ids);
    }
    const go =
      !prev || this.#key === undefined || this.#dueHit || warningsChanged(st, prev, this.#used);
    this.#prev = st;
    this.#dueHit = false;
    if (!go) return;
    const due: number[] = [];
    this.#due = due;
    const list = this.collect();
    const key = JSON.stringify(list);
    const u = h._config.ui.warnings;
    this.#mark(list);
    this.room(list);
    this.stop();
    const now = Date.now();
    const next = nextDue(due, now);
    if (Number.isFinite(next))
      this.#timer = setTimeout(
        () => {
          this.#dueHit = true;
          this.render();
        },
        Math.min(next - now + 50, 2 ** 31 - 1),
      );
    if (key === this.#key) return;
    // A warning that was not there before opens a folded list again.
    const before = new Set(this.#list.map((w) => w.text));
    if (list.some((w) => !before.has(w.text))) this.#fold = undefined;
    this.#key = key;
    this.#list = list;
    const folded =
      u.collapse === "open"
        ? (this.#fold ?? false)
        : !!h._compact || (this.#fold ?? u.collapse === "closed");
    warn.classList.toggle("folded", folded);
    const max = u.max;
    warn.replaceChildren(...(folded ? [] : list.slice(0, max).map((w) => this.button(w))));
    if (list.length && folded) {
      // One badge: a phone opens the list of all, a tablet unfolds it.
      const b = button(
        "wbadge " + (list.some((w) => w.crit) ? "crit" : list.every((w) => w.off) ? "off" : ""),
      );
      b.setAttribute("aria-label", t("nWarnings", { n: list.length }));
      b.title = list.map((w) => w.text).join("\n");
      if (!haIcon(b, h.icons.of("warnings"))) b.append("!");
      const c = document.createElement("span");
      c.className = "cnt";
      c.textContent = String(list.length);
      b.appendChild(c);
      b.addEventListener("click", () => {
        if (h._compact) this.sheet();
        else {
          this.#fold = false;
          this.redraw();
        }
      });
      warn.appendChild(b);
    }
    if (!folded && list.length > max) {
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = t("plusMore", { n: list.length - max });
      more.addEventListener("click", () => {
        this.sheet();
      });
      warn.appendChild(more);
    }
    if (!folded && list.length) {
      const f = button("wfold");
      f.setAttribute("aria-label", t("foldWarnings"));
      f.title = t("fold");
      paint(f, FOLD);
      f.addEventListener("click", () => {
        this.#fold = true;
        this.redraw();
      });
      warn.appendChild(f);
    }
    // One pin per place; several warnings at one place share it. Only a pin that asks for
    // something is a button, and pulses; the others let a tap through to the room.
    for (const p of this.#pins) p.remove();
    this.#pins = pinGroups(list).map(({ at, ws }) => {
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
        (h._mode !== undefined && h._pinTabs.has(h._mode) ? " vis" : "");
      h._at(b, at);
      b.title = ws.map((x) => x.text).join("\n");
      if (!haIcon(b, !act && un ? h.icons.of("offline") : w.icon)) b.textContent = "!";
      if (ws.length > 1) {
        const n = document.createElement("span");
        n.className = "pcnt";
        n.textContent = String(ws.length);
        b.appendChild(n);
      }
      if (act)
        b.addEventListener("click", () => {
          if (ws.length === 1) {
            this.#act(w);
            return;
          }
          const body = h.windows.open(t("here", { n: ws.length }));
          const g = document.createElement("div");
          g.className = "warnall";
          g.append(...ws.map((x) => this.button(x)));
          body.appendChild(g);
        });
      h._world.appendChild(b);
      return b;
    });
  }

  /** Stops the timer that draws the warnings again when a rule's time comes. */
  stop(): void {
    clearTimeout(this.#timer);
  }

  /** Opens the window with every warning. */
  sheet(): void {
    const h = this.#house;
    const list = this.list;
    const body = h.windows.open(t("warningsCount", { n: list.length }), "warnings");
    const g = document.createElement("div");
    g.className = "warnall";
    g.append(...list.map((w) => this.button(w)));
    body.appendChild(g);
  }
}
