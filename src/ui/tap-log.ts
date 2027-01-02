/**
 * The tap log (`ui.debug_taps: true`): why a tap did or did not take, seen on the wall tablet
 * itself.
 *
 * Every touch on the card is kept, the last 200: what it hit, whether the browser took the touch
 * over (a cancel), whether the card swallowed its click, whether what it hit was drawn anew under
 * the finger, what it did (a service, Home Assistant's dialog, a window, a tab, a panel, a room),
 * and how long the screen took to answer it; and each frame the screen was busy for long. A button
 * in the corner lists them; Send to HA puts the list in a notification in Home Assistant, to copy
 * on a computer.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { SOFT } from "../core/hyphens.ts";
import { list, nonEmpty, str, yaml } from "../core/values.ts";
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import { paint } from "./lit.ts";

const KEEP = 200;
/** A tap's effects are those within this many milliseconds of its finger lifting. */
const WAIT = 800;

/** What the card does, as the log names it: the house's member, or a member of one of its parts. */
const EFFECTS: readonly (readonly [(card: HouseView) => object, string, string])[] = [
  [(c) => c, "_svc", "service"],
  [(c) => c, "_moreInfo", "HA dialog"],
  [(c) => c.windows, "open", "window"],
  [(c) => c.windows, "close", "window closed"],
  [(c) => c, "_pickMode", "tab"],
  [(c) => c.controls, "open", "panel"],
  [(c) => c.controls, "close", "panel closed"],
  [(c) => c.controls, "openHeat", "heating history"],
  [(c) => c.rooms, "open", "room"],
  [(c) => c.rooms, "close", "room closed"],
  [(c) => c.cameras, "max", "camera"],
  [(c) => c.windows, "openMotion", "motion window"],
];

const STYLE = `
.dgb { position: absolute; right: 12px; bottom: 12px; z-index: 40; width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ffffff2e; background: #0b0f15cc;
  color: var(--hv-text); display: grid; place-items: center; padding: 0; cursor: pointer; pointer-events: auto; font: 600 13px/1 Roboto, Noto, sans-serif; }
.dgb.bad { background: #e5484d; border-color: #e5484d; }
.dgb svg { width: 22px; height: 22px; fill: currentColor; }
.dgs { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; margin-bottom: 12px; }
.dgs div { padding: 10px 12px; border-radius: 14px; background: #ffffff0d; border: 1px solid #ffffff1a; }
.dgs b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; } .dgs small { color: var(--hv-text2); }
.dgs .bad b { color: #ff8a8a; }
.dgl { display: flex; flex-direction: column; gap: 6px; }
.dgl div { padding: 8px 12px; border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; font-size: 13px; line-height: 1.4; overflow-wrap: anywhere; }
.dgl div.bad { border-color: #e5484d88; } .dgl small { color: var(--hv-text2); }
.dga { display: flex; gap: 8px; margin: 12px 0; } .dga button { flex: 1; min-height: 44px; border-radius: 22px; border: 1px solid #ffffff24; background: #ffffff12; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
`;

/** A touch on the card, and what came of it. */
export interface Tap {
  /** When the finger went down, as a date. */
  readonly at: number;
  /** When the finger went down, on the page's clock. */
  readonly t0: number;
  readonly x: number;
  readonly y: number;
  readonly type: string;
  /** What it hit. */
  readonly el: EventTarget | undefined;
  /** What it hit, in words. */
  readonly what: string;
  readonly effects: string[];
  /** How far the finger moved, in pixels. */
  moved: number;
  /** How many changes its own control showed. */
  changed: number;
  mo?: MutationObserver | null;
  end?: "up" | "cancel";
  held?: number;
  /** What it hit was no longer there when the finger lifted. */
  gone?: boolean;
  upAt?: number;
  frame?: number;
  swallowed?: boolean;
  settled?: boolean;
  bad?: boolean;
  answer?: number;
  delay?: number;
  busy?: number;
}

/** A frame the screen was busy for long. */
export interface LongFrame {
  readonly at: number;
  readonly ms: number;
  readonly why: string;
}

/** A tap, in words. */
export interface TapLine {
  readonly bad: boolean | undefined;
  readonly text: string;
  readonly small: string;
}

/** The scripts that held a long frame up, each in words, as long-animation-frame entries tell. */
function scriptsOf(x: PerformanceEntry): string[] {
  const s: unknown = Reflect.get(x, "scripts");
  return list(s).map((v) => {
    const o = yaml(v);
    const fn = nonEmpty(o.sourceFunctionName) ?? nonEmpty(o.invoker) ?? "";
    const url = nonEmpty(str(o.sourceURL)?.split("/").pop()) ?? "";
    return `${fn} ${url}`.trim();
  });
}

function processingStartOf(x: PerformanceEntry): number {
  const v: unknown = Reflect.get(x, "processingStart");
  return typeof v === "number" ? v : Number.NaN;
}

/** Event Timing's options; `durationThreshold` is not in TypeScript's DOM types yet. */
const EVENT_TIMING: PerformanceObserverInit & { durationThreshold: number } = {
  type: "event",
  durationThreshold: 16,
  buffered: false,
};

/** The tap log of a card: it notes the card's taps and what came of them, and lists them. */
export class TapLog {
  /** The card it notes. */
  readonly card: HouseView;
  /** The taps, the newest first. */
  taps: Tap[] = [];
  /** The long frames, the newest first. */
  frames: LongFrame[] = [];
  /** The tap whose finger went down last. */
  cur: Tap | null = null;
  /** How deep in the card's own calls it is: only the outermost is noted. */
  depth = 0;
  /** The button in the corner. */
  readonly btn: HTMLButtonElement;
  /** Draws the list again while it is open. */
  render: (() => void) | null = null;

  constructor(card: HouseView) {
    this.card = card;
    const root = card.shadowRoot;
    if (root && !root.getElementById("dgstyle")) {
      const st = document.createElement("style");
      st.id = "dgstyle";
      st.textContent = STYLE;
      root.appendChild(st);
    }
    // What the card does, noted on the tap it answers. The card calls these through itself or its
    // parts, so they are wrapped where it finds them.
    for (const [of, m, what] of EFFECTS) {
      const owner = of(card);
      const f: unknown = Reflect.get(owner, m);
      if (typeof f !== "function") continue;
      Reflect.set(owner, m, (...a: unknown[]) => {
        // Only the outermost: opening a window closes the one before.
        if (!this.depth) this.effect(what, TapLog.detail(what, a));
        this.depth += 1;
        try {
          const r: unknown = Reflect.apply(f, owner, a);
          return r;
        } finally {
          this.depth--;
        }
      });
    }
    const c = card._card;
    c.addEventListener(
      "pointerdown",
      (e) => {
        this.down(e);
      },
      true,
    );
    window.addEventListener(
      "pointerup",
      (e) => {
        this.up(e);
      },
      true,
    );
    window.addEventListener(
      "pointercancel",
      () => {
        this.cancel();
      },
      true,
    );
    // After the card's own: it may have swallowed the click.
    c.addEventListener(
      "click",
      (e) => {
        this.click(e);
      },
      true,
    );
    // The screen: how long each tap took to be answered (Event Timing), and frames it was busy for long.
    try {
      new PerformanceObserver((l) => {
        for (const x of l.getEntries()) this.timing(x);
      }).observe(EVENT_TIMING);
    } catch {
      // Not in this browser.
    }
    const longs = new PerformanceObserver((l) => {
      for (const x of l.getEntries()) this.long(x);
    });
    try {
      longs.observe({ type: "long-animation-frame", buffered: false });
    } catch {
      try {
        longs.observe({ type: "longtask", buffered: false });
      } catch {
        // None.
      }
    }
    const btn = (this.btn = document.createElement("button"));
    btn.type = "button";
    btn.className = "dgb";
    btn.setAttribute("aria-label", "Tap log");
    paint(
      btn,
      html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 12h-4v-2h4m0 6h-4v-2h4m6-6h-2.81a6 6 0 0 0-1.82-1.96L17 4.41 15.59 3l-2.17 2.17a6 6 0 0 0-2.83 0L8.41 3 7 4.41l1.62 1.63C7.88 6.55 7.26 7.22 6.81 8H4v2h2.09c-.05.33-.09.66-.09 1v1H4v2h2v1c0 .34.04.67.09 1H4v2h2.81A6 6 0 0 0 12 21a6 6 0 0 0 5.19-3H20v-2h-2.09c.05-.33.09-.66.09-1v-1h2v-2h-2v-1c0-.34-.04-.67-.09-1H20z"/></svg>`,
    );
    btn.addEventListener("click", () => {
      this.open();
    });
    card._ui.appendChild(btn);
  }

  /** What came of an effect of the card's, in words: a service and its entities, the entity of a dialog, a window's title. */
  static detail(what: string, a: readonly unknown[]): string {
    if (what === "service") {
      const ids = yaml(a[2]).entity_id;
      return `${String(a[0])}.${String(a[1])} ${(ids ? list(ids) : []).map(String).join(", ")}`;
    }
    return what === "HA dialog" || what === "window" ? String(a[0]) : "";
  }

  /** What an element is, in words: its control's tag, classes and label. */
  name(el: EventTarget | null | undefined): string {
    const hit = el instanceof Element ? el : null;
    const e =
      hit?.closest("button, [role=button], .it, polygon, .sheet .box, .rpanel, .cpanel, .hpanel") ??
      hit;
    if (!e) return "?";
    const title = e instanceof HTMLElement ? e.title : "";
    const lab =
      nonEmpty(e.getAttribute("aria-label")) ??
      (title ||
        (e.tagName === "BUTTON" ? e.textContent.replaceAll(SOFT, "").trim().slice(0, 30) : ""));
    const cls =
      typeof e.className === "string"
        ? e.className.split(" ").filter(Boolean).slice(0, 2).join(".")
        : "";
    return `${e.tagName.toLowerCase()}${cls ? "." + cls : ""}${lab ? ` "${lab}"` : ""}`;
  }

  /** A finger went down on the card. */
  down(e: PointerEvent): void {
    const path = e.composedPath();
    if (path.includes(this.btn)) return;
    const t = path[0];
    const cur: Tap = (this.cur = {
      at: Date.now(),
      t0: performance.now(),
      x: e.clientX,
      y: e.clientY,
      type: e.pointerType,
      el: t,
      what: this.name(t),
      effects: [],
      moved: 0,
      changed: 0,
    });
    // A tap that changes what its own control shows (a switch, a choice) did something too,
    // though no service or window came of it.
    const ctl =
      t instanceof Element
        ? t.closest(
            "button, [role=button], [role=switch], [role=tab], [role=radio], input, summary",
          )
        : null;
    if (ctl) {
      // The card's own press feedback is no effect.
      const cls = (v: string | null) =>
        (v ?? "")
          .split(" ")
          .filter((k) => k && k !== "press")
          .sort()
          .join(" ");
      cur.mo = new MutationObserver((l) => {
        if (cur.upAt && performance.now() - cur.upAt <= WAIT)
          cur.changed += l.filter(
            (r) =>
              r.attributeName !== "class" ||
              !(r.target instanceof Element) ||
              cls(r.oldValue) !== cls(r.target.getAttribute("class")),
          ).length;
      });
      cur.mo.observe(ctl, {
        attributes: true,
        attributeOldValue: true,
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    this.taps.unshift(cur);
    this.taps.length = Math.min(this.taps.length, KEEP);
  }

  /** A finger lifted. */
  up(e: PointerEvent): void {
    const c = this.cur;
    if (!c || c.end) return;
    c.end = "up";
    c.held = Math.round(performance.now() - c.t0);
    c.moved = Math.round(Math.hypot(e.clientX - c.x, e.clientY - c.y));
    // Drawn anew under the finger: the element it went down on is no longer there.
    c.gone = !(c.el instanceof Node && c.el.isConnected);
    const upAt = (c.upAt = performance.now());
    setTimeout(() => {
      this.settle(c);
    }, WAIT);
    // How long until the screen showed the next frame after the finger lifted.
    requestAnimationFrame(() =>
      setTimeout(() => {
        c.frame = Math.round(performance.now() - upAt);
      }, 0),
    );
  }

  /** The browser took a touch over. */
  cancel(): void {
    const c = this.cur;
    if (!c || c.end) return;
    c.end = "cancel";
    c.held = Math.round(performance.now() - c.t0);
    c.upAt = performance.now();
    setTimeout(() => {
      this.settle(c);
    }, WAIT);
  }

  /** A click reached the card, perhaps swallowed by it. */
  click(e: Event): void {
    const c = this.cur;
    if (!c || e.composedPath().includes(this.btn)) return;
    // Nothing else tells that a handler before this one stopped the click.
    if (Reflect.get(e, "cancelBubble")) c.swallowed = true;
  }

  /** Notes what the card did, on the tap it answers. */
  effect(what: string, det: string): void {
    const c = this.cur;
    if (!c || c.settled) return;
    if (c.upAt && performance.now() - c.upAt > WAIT) return;
    c.effects.push(det ? `${what}: ${det}` : what);
  }

  /**
   * Notes how long a tap took to be answered: the longest pointer or click event near it, input
   * delay, processing and until the next frame was shown.
   */
  timing(x: PerformanceEntry): void {
    const c = this.taps.find((t) => Math.abs(t.t0 - x.startTime) < 1500);
    if (!c || !/pointer|click/.test(x.name)) return;
    c.answer = Math.max(c.answer ?? 0, Math.round(x.duration));
    c.delay = Math.max(c.delay ?? 0, Math.round(processingStartOf(x) - x.startTime));
  }

  /** Notes a frame the screen was busy for long, and the tap it held up. */
  long(x: PerformanceEntry): void {
    const f: LongFrame = {
      at: Date.now() - Math.round(performance.now() - x.startTime),
      ms: Math.round(x.duration),
      why: scriptsOf(x).filter(Boolean).slice(0, 2).join(", "),
    };
    this.frames.unshift(f);
    this.frames.length = Math.min(this.frames.length, 50);
    const c = this.taps.find(
      (t) => x.startTime < ((t.upAt ?? 0) || t.t0) + WAIT && x.startTime + x.duration > t.t0,
    );
    if (c) c.busy = Math.max(c.busy ?? 0, f.ms);
  }

  /** A tap's time is up: what came of it is final. */
  settle(c: Tap): void {
    c.settled = true;
    c.mo?.disconnect();
    c.mo = null;
    if (!c.effects.length && c.changed) c.effects.push("its control changed");
    c.bad = c.end === "cancel" || !c.effects.length;
    this.btn.classList.toggle(
      "bad",
      this.taps.slice(0, 20).some((t) => t.bad),
    );
    this.render?.();
  }

  /** Every tap, in words. */
  lines(): TapLine[] {
    const t = (ms: number) => new Date(ms).toLocaleTimeString();
    return this.taps.map((c) => {
      const why: string[] = [];
      if (c.end === "cancel") why.push("the browser took the touch over (cancel)");
      if (c.gone) why.push("what it hit was drawn anew under the finger");
      if (c.swallowed && !c.effects.length) why.push("its click was swallowed");
      if (c.end === "up" && (c.held ?? 0) >= 500) why.push(`held ${String(c.held)} ms`);
      const did = c.effects.length
        ? c.effects.join("; ")
        : c.end
          ? c.end === "cancel"
            ? "nothing"
            : "nothing the log knows of"
          : "finger still down";
      const slow = [
        c.answer != null
          ? `answered in ${String(c.answer)} ms`
          : c.frame != null
            ? `next frame ${String(c.frame)} ms`
            : "",
        c.busy ? `busy ${String(c.busy)} ms` : "",
      ]
        .filter(Boolean)
        .join(", ");
      return {
        bad: c.bad,
        text: `${t(c.at)} ${c.type} ${c.what}: ${did}`,
        small: [
          why.join("; "),
          `${c.held != null ? String(c.held) : "-"} ms down, moved ${String(c.moved)} px`,
          slow,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    });
  }

  /** The whole log as text, to send to Home Assistant. */
  text(): string {
    const n = this.taps.length;
    const bad = this.taps.filter((c) => c.bad).length;
    return [
      `house-view-card tap log, ${new Date().toLocaleString()}, ${navigator.userAgent}`,
      `${String(n)} taps, ${String(bad)} without effect; screen ${String(innerWidth)}x${String(innerHeight)} @${String(devicePixelRatio)}`,
      ...this.lines().map((l) => `${l.bad ? "!! " : ""}${l.text} (${l.small})`),
      "Long frames:",
      ...this.frames.map(
        (f) => `${new Date(f.at).toLocaleTimeString()} ${String(f.ms)} ms ${f.why}`,
      ),
    ].join("\n");
  }

  /** Opens the list in a window of the card's. */
  open(): void {
    this.depth = 1;
    const body = this.card.windows.open("Tap log", "taplog");
    this.depth = 0;
    const render = () => {
      if (!body.isConnected) {
        this.render = null;
        return;
      }
      const done = this.taps.filter((c) => c.settled);
      const bad = done.filter((c) => c.bad).length;
      const slow = done.filter((c) => (c.answer ?? c.frame ?? 0) > 200).length;
      const rows = this.lines()
        .filter((_, i) => this.taps[i]?.settled)
        .slice(0, 60);
      paint(
        body,
        html`<div class="dgs"><div><b>${done.length}</b><small>Taps</small></div><div class="${bad ? "bad" : ""}"><b>${bad}</b><small>Without effect</small></div>
        <div class="${slow ? "bad" : ""}"><b>${slow}</b><small>Slower than 200 ms</small></div><div><b>${this.frames.length}</b><small>Long frames</small></div></div>
        <div class="dga"><button type="button" data-a="send">Send to HA</button><button type="button" data-a="clear">Clear</button></div>
        <div class="dgl">${rows.length ? rows.map((l) => html`<div class="${l.bad ? "bad" : ""}">${l.text}<br><small>${l.small}</small></div>`) : html`<small>Tap around the card; each tap is listed here.</small>`}</div>`,
      );
      const send = body.querySelector("[data-a=send]");
      send?.addEventListener("click", () => {
        void this.card._hass?.callService("persistent_notification", "create", {
          title: "Tap log",
          message: "```\n" + this.text() + "\n```",
          notification_id: "house_view_card_tap_log",
        });
        answer(this.card, send);
      });
      body.querySelector("[data-a=clear]")?.addEventListener("click", () => {
        this.taps = [];
        this.frames = [];
        this.btn.classList.remove("bad");
        render();
      });
    };
    this.render = render;
    render();
  }
}
