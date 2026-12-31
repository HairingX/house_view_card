import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HouseView } from "../../src/ui/card.ts";
import { TapLog, type Tap } from "../../src/ui/tap-log.ts";
import { mount, settle } from "../fixtures/card.ts";
import * as press from "../../src/ui/press.ts";

/** The observers made, with what they observe; types in `refuse` are refused as a browser would. */
const observers: { cb: PerformanceObserverCallback; types: string[] }[] = [];
let refuse: string[] = [];

class FakeObserver {
  readonly o: { cb: PerformanceObserverCallback; types: string[] };
  constructor(cb: PerformanceObserverCallback) {
    this.o = { cb, types: [] };
    observers.push(this.o);
  }
  observe(init: PerformanceObserverInit): void {
    const type = init.type ?? "";
    if (refuse.includes(type)) throw new TypeError(`no ${type}`);
    this.o.types.push(type);
  }
  disconnect(): void {
    this.o.types = [];
  }
}

/** Hands entries to the observer of a type. */
function observe(type: string, entries: Record<string, unknown>[]): void {
  const o = observers.find((x) => x.types.includes(type));
  if (!o) throw new Error(`nothing observes ${type}`);
  const list = { getEntries: () => entries };
  Reflect.apply(o.cb, undefined, [list, undefined]);
}

function pointer(type: string, x = 0, y = 0): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    composed: true,
    clientX: x,
    clientY: y,
    pointerType: "touch",
  });
}

async function tapLog(more: Record<string, unknown> = {}) {
  const m = await mount(
    { tabs: [{ id: "home", items: [] }], ui: { debug_taps: true }, ...more },
    { "light.lamp": "on" },
  );
  await settle();
  const log = m.card._tapLog;
  if (!log) throw new Error("no tap log");
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "Date", "performance", "requestAnimationFrame"],
  });
  const target = document.createElement("button");
  target.className = "it press";
  target.setAttribute("aria-label", "Lamp");
  m.card._ui.appendChild(target);
  return { ...m, log, target };
}

beforeEach(() => {
  observers.length = 0;
  refuse = [];
  vi.stubGlobal("PerformanceObserver", FakeObserver);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the tap log", () => {
  it("is not there unless asked for", async () => {
    const m = await mount({ tabs: [{ id: "home", items: [] }] }, {});
    await settle();
    expect(m.card._tapLog).toBeUndefined();
    expect(m.card.shadowRoot?.querySelector(".dgb")).toBeNull();
  });

  it("puts its button in the corner, and its style in the card once", async () => {
    const { card } = await tapLog();
    const again = new TapLog(card);
    expect(card.shadowRoot?.querySelectorAll("#dgstyle").length).toBe(1);
    expect(card.shadowRoot?.querySelectorAll(".dgb").length).toBe(2);
    expect(again.btn.getAttribute("aria-label")).toBe("Tap log");
  });

  it("leaves alone what the card has not got", async () => {
    const { card } = await tapLog();
    Object.defineProperty(card.windows, "openMotion", { value: undefined });
    expect(() => new TapLog(card)).not.toThrow();
    expect(Reflect.get(card.windows, "openMotion")).toBeUndefined();
  });

  it("notes a tap, what it did, and how long the screen took", async () => {
    const { card, log, target } = await tapLog();
    target.dispatchEvent(pointer("pointerdown", 10, 10));
    expect(log.cur?.what).toBe('button.it.press "Lamp"');
    vi.advanceTimersByTime(100);
    window.dispatchEvent(pointer("pointerup", 13, 14));
    card._svc("light", "toggle", { entity_id: "light.lamp" });
    card._moreInfo("light.lamp");
    vi.advanceTimersToNextFrame();
    vi.advanceTimersByTime(800);
    const tap = log.taps[0];
    expect(tap?.held).toBe(100);
    expect(tap?.moved).toBe(5);
    expect(tap?.frame).toBeGreaterThanOrEqual(0);
    expect(tap?.effects).toEqual(["service: light.toggle light.lamp", "HA dialog: light.lamp"]);
    expect(tap?.bad).toBe(false);
    expect(log.btn.classList.contains("bad")).toBe(false);
    observe("event", [
      {
        name: "pointerup",
        startTime: tap?.t0 ?? 0,
        duration: 40.4,
        processingStart: (tap?.t0 ?? 0) + 3,
      },
      {
        name: "click",
        startTime: tap?.t0 ?? 0,
        duration: 120,
        processingStart: (tap?.t0 ?? 0) + 2,
      },
      { name: "keydown", startTime: tap?.t0 ?? 0, duration: 999 },
      { name: "pointerdown", startTime: (tap?.t0 ?? 0) + 5000, duration: 999 },
    ]);
    expect([tap?.answer, tap?.delay]).toEqual([120, 3]);
    expect(log.lines()[0]?.small).toBe("100 ms down, moved 5 px · answered in 120 ms");
  });

  it("notes the long frames, what held them up, and the tap they held up", async () => {
    const { log, target } = await tapLog();
    target.dispatchEvent(pointer("pointerdown"));
    const t0 = log.cur?.t0 ?? 0;
    observe("long-animation-frame", [
      {
        startTime: t0 + 10,
        duration: 90,
        scripts: [
          { sourceFunctionName: "draw", sourceURL: "https://example.com/x/card.js" },
          { invoker: "BUTTON.onclick" },
          {},
        ],
      },
      { startTime: t0 + 20, duration: 60 },
      { startTime: t0 + 5000, duration: 300 },
    ]);
    expect(log.frames.map((f) => [f.ms, f.why])).toEqual([
      [300, ""],
      [60, ""],
      [90, "draw card.js, BUTTON.onclick"],
    ]);
    expect(log.taps[0]?.busy).toBe(90);
    window.dispatchEvent(pointer("pointerup"));
    observe("long-animation-frame", [{ startTime: t0 + 700, duration: 120 }]);
    expect(log.taps[0]?.busy).toBe(120);
    for (let i = 0; i < 60; i++) observe("long-animation-frame", [{ startTime: 0, duration: 1 }]);
    expect(log.frames.length).toBe(50);
    expect(log.text()).toContain("Long frames:\n");
  });

  it("listens to what this browser offers of the screen's timing, and to nothing it refuses", async () => {
    refuse = ["long-animation-frame"];
    const a = await tapLog();
    expect(observers.flatMap((o) => o.types)).toEqual(["event", "longtask"]);
    a.card.remove();
    vi.useRealTimers();
    observers.length = 0;
    refuse = ["event", "long-animation-frame", "longtask"];
    const b = await tapLog();
    expect(observers.flatMap((o) => o.types)).toEqual([]);
    expect(b.log.btn.isConnected).toBe(true);
  });

  it("names a tap that changed only its own control, and none that did nothing", async () => {
    const { log, target } = await tapLog();
    target.dispatchEvent(pointer("pointerdown"));
    // Before the finger lifts, and the card's own press feedback: no change.
    target.setAttribute("aria-pressed", "true");
    await Promise.resolve();
    vi.advanceTimersByTime(10);
    window.dispatchEvent(pointer("pointerup"));
    target.className = "press it";
    await Promise.resolve();
    expect(log.cur?.changed).toBe(0);
    target.className = "it on";
    target.textContent = "On";
    target.removeAttribute("class");
    await Promise.resolve();
    expect(log.cur?.changed).toBe(3);
    vi.advanceTimersByTime(800);
    target.setAttribute("aria-pressed", "false");
    await Promise.resolve();
    expect(log.taps[0]?.changed).toBe(3);
    expect(log.taps[0]?.effects).toEqual(["its control changed"]);
    expect(log.taps[0]?.bad).toBe(false);

    const plain = document.createElement("div");
    log.card._ui.appendChild(plain);
    plain.dispatchEvent(pointer("pointerdown"));
    window.dispatchEvent(pointer("pointerup"));
    // Too late to count, though the tap's time is not up yet (a busy screen delays it).
    const late = log.cur;
    if (late?.upAt != null) late.upAt -= 900;
    log.effect("tab", "");
    vi.advanceTimersByTime(800);
    expect(log.taps[0]?.effects).toEqual([]);
    expect(log.taps[0]?.bad).toBe(true);
    expect(log.btn.classList.contains("bad")).toBe(true);
    expect(log.lines()[0]?.text).toMatch(/ touch div: nothing the log knows of$/);
  });

  it("tells a touch the browser took over, a swallowed click, a long press and what was drawn anew", async () => {
    const { card, log, target } = await tapLog();
    target.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(30);
    window.dispatchEvent(new Event("pointercancel"));
    window.dispatchEvent(new Event("pointercancel"));
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(800);
    expect(log.taps[0]?.end).toBe("cancel");
    expect(log.lines()[0]?.text).toMatch(/: nothing$/);
    expect(log.lines()[0]?.small).toBe(
      "the browser took the touch over (cancel) · 30 ms down, moved 0 px",
    );

    target.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(600);
    target.remove();
    const click = new MouseEvent("click", { bubbles: true, composed: true });
    click.stopPropagation();
    vi.spyOn(click, "composedPath").mockReturnValue([card._ui]);
    log.click(click);
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersToNextFrame();
    vi.advanceTimersByTime(800);
    expect(log.lines()[0]?.small).toMatch(
      /^what it hit was drawn anew under the finger; its click was swallowed; held 600 ms · 600 ms down, moved 0 px · next frame \d+ ms$/,
    );

    // A tap that swallowed its click and still did something: not counted against it.
    card._card.dispatchEvent(pointer("pointerdown"));
    const done = log.cur;
    if (done) {
      done.swallowed = true;
      done.effects.push("tab");
    }
    expect(log.lines()[0]?.small).toBe("- ms down, moved 0 px");
    expect(log.lines()[0]?.text).toMatch(/: tab$/);
  });

  it("ignores its own button, and clicks with no tap before them", async () => {
    const { log, target } = await tapLog();
    log.btn.dispatchEvent(pointer("pointerdown"));
    expect(log.cur).toBeNull();
    log.btn.click();
    log.btn.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    window.dispatchEvent(pointer("pointerup"));
    window.dispatchEvent(new Event("pointercancel"));
    log.effect("tab", "");
    log.click(new MouseEvent("click"));
    log.timing({ name: "click", startTime: 0, duration: 1 } as PerformanceEntry);
    expect(log.taps).toEqual([]);
    target.dispatchEvent(pointer("pointerdown"));
    const own = new MouseEvent("click");
    own.stopPropagation();
    vi.spyOn(own, "composedPath").mockReturnValue([log.btn]);
    log.click(own);
    expect(log.cur?.swallowed).toBeUndefined();
  });

  it("notes only the outermost of the card's own calls, while the tap is open", async () => {
    const { card, log, target } = await tapLog();
    target.dispatchEvent(pointer("pointerdown"));
    card.windows.open("Lights", "lights");
    card.windows.open("Lights again", "lights");
    card.windows.close();
    expect(log.cur?.effects).toEqual(["window: Lights", "window: Lights again", "window closed"]);
    expect(log.depth).toBe(0);
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(800);
    log.effect("tab", "");
    expect(log.taps[0]?.effects.length).toBe(3);
    expect(log.lines()[0]?.text).toContain(": window: Lights; window: Lights again; window closed");
  });

  it("is back at the outermost call after one of the card's calls fails", () => {
    const card = new HouseView();
    card._card = document.createElement("div");
    card._ui = document.createElement("div");
    Reflect.set(card, "_pickMode", () => {
      throw new Error("no such tab");
    });
    const log = new TapLog(card);
    expect(() => {
      card._pickMode("nowhere");
    }).toThrow("no such tab");
    expect(log.depth).toBe(0);
  });

  it("keeps the last 200 taps", async () => {
    const { log, target } = await tapLog();
    for (let i = 0; i < 205; i++) target.dispatchEvent(pointer("pointerdown"));
    expect(log.taps.length).toBe(200);
    expect(log.lines()[0]?.text).toMatch(/: finger still down$/);
  });

  it("lists the taps in a window, sends them to Home Assistant and clears them", async () => {
    const { card, hass, log, target } = await tapLog();
    log.btn.click();
    const body = () => card.shadowRoot?.querySelector(".sheet .body, .sheet");
    expect(card.shadowRoot?.textContent).toContain("Tap around the card; each tap is listed here.");
    const ok = vi.spyOn(press, "answer");
    target.dispatchEvent(pointer("pointerdown"));
    card._svc("light", "toggle", { entity_id: "light.lamp" });
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(800);
    target.dispatchEvent(pointer("pointerdown"));
    const slow = log.cur;
    if (slow) slow.answer = 300;
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(800);
    target.dispatchEvent(pointer("pointerdown"));
    window.dispatchEvent(new Event("pointercancel"));
    vi.advanceTimersByTime(800);
    const shown = [...(card.shadowRoot?.querySelectorAll(".dgl div") ?? [])];
    expect(shown.map((d) => d.className)).toEqual(["bad", "bad", ""]);
    const stats = [...(card.shadowRoot?.querySelectorAll(".dgs div") ?? [])];
    expect(stats.map((d) => [d.querySelector("b")?.textContent, d.className])).toEqual([
      ["3", ""],
      ["2", "bad"],
      ["1", "bad"],
      ["0", ""],
    ]);
    card.shadowRoot?.querySelector<HTMLElement>("[data-a=send]")?.click();
    const sent = hass.calls.at(-1);
    expect([sent?.domain, sent?.service]).toEqual(["persistent_notification", "create"]);
    const message: unknown = expect.stringMatching(
      /^```\nhouse-view-card tap log, .*\n3 taps, 2 without effect; /,
    );
    expect(sent?.data).toEqual({
      title: "Tap log",
      message,
      notification_id: "house_view_card_tap_log",
    });
    expect(ok).toHaveBeenCalled();
    card.shadowRoot?.querySelector<HTMLElement>("[data-a=clear]")?.click();
    expect(log.taps).toEqual([]);
    expect(log.btn.classList.contains("bad")).toBe(false);
    expect(card.shadowRoot?.textContent).toContain("Tap around the card");
    expect(body()).not.toBeNull();
    // Closed: no longer drawn, and forgotten once a tap ends.
    card.windows.close();
    expect(log.render).not.toBeNull();
    target.dispatchEvent(pointer("pointerdown"));
    window.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(800);
    expect(log.render).toBeNull();
  });

  it("sends nothing without Home Assistant", async () => {
    const { card, log } = await tapLog();
    card._hass = undefined;
    log.open();
    card.shadowRoot?.querySelector<HTMLElement>("[data-a=send]")?.click();
    expect(card.shadowRoot?.querySelector("[data-a=send]")).not.toBeNull();
  });
});

describe("a tap, in words", () => {
  const log = (): TapLog => {
    const card = new HouseView();
    card._card = document.createElement("div");
    card._ui = document.createElement("div");
    return new TapLog(card);
  };

  it("works on a card not drawn yet, wrapping only what the card does", () => {
    const card = new HouseView();
    card._card = document.createElement("div");
    card._ui = document.createElement("div");
    Reflect.set(card, "_camMax", 1);
    const l = new TapLog(card);
    expect(Reflect.get(card, "_camMax")).toBe(1);
    expect(card._ui.contains(l.btn)).toBe(true);
  });

  it("names the control hit, by its label, title or text", () => {
    const l = log();
    const wrap = document.createElement("div");
    wrap.innerHTML = `<button class="a b c" aria-label="Lamp"><span id="in">x</span></button>
      <button id="titled" title="Fan"></button><button id="text">  Open the garage door and the gate now </button>
      <div id="bare"></div><div id="cls" class="it"></div>
      <svg><polygon id="poly"></polygon></svg>`;
    const q = (s: string) => wrap.querySelector(s);
    expect(l.name(q("#in"))).toBe('button.a.b "Lamp"');
    expect(l.name(q("#titled"))).toBe('button "Fan"');
    expect(l.name(q("#text"))).toBe('button "Open the garage door and the g"');
    expect(l.name(q("#bare"))).toBe("div");
    expect(l.name(q("#cls"))).toBe("div.it");
    // An SVG element's className is no string in a browser.
    const poly = q("#poly");
    Object.defineProperty(poly, "className", { value: { baseVal: "room" } });
    expect(l.name(poly)).toBe("polygon");
    expect(l.name(window)).toBe("?");
    expect(l.name(null)).toBe("?");
    expect(l.name(undefined)).toBe("?");
  });

  it("says what the card's calls did", () => {
    expect(
      TapLog.detail("service", ["light", "turn_on", { entity_id: ["light.a", "light.b"] }]),
    ).toBe("light.turn_on light.a, light.b");
    expect(TapLog.detail("service", ["script", "run"])).toBe("script.run ");
    expect(TapLog.detail("HA dialog", ["light.a"])).toBe("light.a");
    expect(TapLog.detail("window", ["Lights"])).toBe("Lights");
    expect(TapLog.detail("tab", ["climate"])).toBe("");
  });

  it("notes a touch on what is no element", () => {
    const l = log();
    const text = document.createTextNode("x");
    l.card._card.appendChild(text);
    text.dispatchEvent(pointer("pointerdown"));
    expect(l.cur?.what).toBe("?");
    expect(l.cur?.mo).toBeUndefined();
  });

  it("lists a tap still under way", () => {
    const l = log();
    const tap: Tap = {
      at: 0,
      t0: 0,
      x: 0,
      y: 0,
      type: "mouse",
      el: undefined,
      what: "?",
      effects: [],
      moved: 0,
      changed: 0,
      end: "up",
      held: 20,
      busy: 70,
    };
    const unheld = { ...tap, busy: 0 };
    Reflect.deleteProperty(unheld, "held");
    l.taps = [tap, unheld];
    expect(l.lines().map((x) => x.small)).toEqual([
      "20 ms down, moved 0 px · busy 70 ms",
      "- ms down, moved 0 px",
    ]);
    l.timing({ name: "pointerdown", startTime: 0, duration: 10 } as PerformanceEntry);
    expect(tap.answer).toBe(10);
    expect(tap.delay).toBeNaN();
  });
});
