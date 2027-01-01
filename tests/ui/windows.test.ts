import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle } from "../fixtures/card.ts";
import { hold, open, press } from "../fixtures/windows.ts";
import { openWindow, registerParts } from "../../src/ui/windows.ts";
import { readWindow } from "../../src/config/windows.ts";
import { HouseView } from "../../src/ui/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import { fillPics, kit, optText, pic } from "../../src/ui/windows/kit.ts";
import { render } from "lit";
import { Windows } from "../../src/ui/sheets.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a window that is not in the YAML", () => {
  it("opens Home Assistant's dialog of the entity given, and warns", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    const more = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    await card.windows.openNamed("nope", "light.lamp");
    expect(more).toHaveBeenCalledWith("light.lamp");
    expect(warn).toHaveBeenCalledWith("house-view-card: windows: no window called nope");
    await card.windows.openNamed("nope", undefined);
    expect(more).toHaveBeenCalledTimes(1);
    expect(card.shadowRoot?.querySelector(".sheet")).toBeNull();
  });
});

describe("a window", () => {
  it("is titled by its title, else by its name, with its style added once", async () => {
    const { card, q } = await open({
      w: { title: "Washer", picture: "mdi:washing-machine" },
      v: {},
    });
    expect(q("h3 > span").textContent).toBe("Washer");
    expect(q("h3 > span").classList.contains("wtt")).toBe(true);
    expect(q(".wtpic ha-icon").getAttribute("icon")).toBe("mdi:washing-machine");
    expect(q(".box").classList.contains("pnx")).toBe(true);
    await card.windows.openNamed("v", undefined);
    const root = card.shadowRoot;
    expect(root?.querySelector(".sheet h3 > span")?.textContent).toBe("v");
    expect(root?.querySelectorAll("style[data-windows]").length).toBe(1);
  });

  it("takes classes for its box and the address of its tabs from whoever opens it", async () => {
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    openWindow(
      card,
      "x",
      readWindow({ tabs: [{ title: "One" }, { title: "Two", key: "b" }] }),
      null,
      {
        cls: ["big", "wide"],
        key: (k) => `mine:${String(k)}`,
        tab: "b",
      },
    );
    const box = card.shadowRoot?.querySelector(".box");
    expect(box?.classList.contains("big")).toBe(true);
    expect(box?.classList.contains("wide")).toBe(true);
    expect(card.windows.key).toBe("mine:b");
  });

  it("draws a part of the card's own, also one that draws only once", async () => {
    registerParts();
    registerParts({ heroes: {}, blocks: {}, badges: {} });
    let drawn = 0;
    registerParts({
      blocks: {
        once: (_c, el) => {
          el.textContent = "once";
          drawn++;
          return undefined;
        },
      },
    });
    const { all, set } = await open({ w: { blocks: [{ type: "once" }] } }, { "sensor.a": "1" });
    set({ "sensor.a": "2" });
    expect(all(".wb").map((e) => e.textContent)).toEqual(["once"]);
    expect(drawn).toBe(1);
  });

  it("warns of a hero or a block it does not know, and draws the rest", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { all } = await open({
      w: {
        hero: { type: "nope" },
        blocks: [{ type: "nada" }, { type: "list", entities: ["sensor.a"] }],
      },
    });
    expect(warn).toHaveBeenCalledWith("house-view-card: windows.w: no hero called nope");
    expect(warn).toHaveBeenCalledWith("house-view-card: windows.w: no block called nada");
    expect(all(".wb").length).toBe(1);
  });

  it("gives a block its title above it, and leaves a group's and the settings' to them", async () => {
    const { all } = await open({
      w: {
        blocks: [
          { type: "list", title: "Readings", entities: [] },
          { type: "group", title: "Group", blocks: [] },
          { type: "settings", title: "Settings", entities: [] },
        ],
      },
    });
    expect(all(".wbh").map((e) => e.textContent)).toEqual(["Readings", "Group"]);
    expect(all(".crl").map((e) => e.textContent)).toEqual(["Settings"]);
  });

  it("folds a block away under its title, closed or open", async () => {
    const { all } = await open({
      w: {
        blocks: [
          { type: "list", title: "Closed", collapse: true, entities: [] },
          { type: "group", title: "Open", icon: "mdi:x", collapse: "open", blocks: [] },
          { type: "settings", title: "Never", collapse: true, entities: [] },
        ],
      },
    });
    const d = all("details.c9adv") as HTMLDetailsElement[];
    expect(d.map((e) => e.open)).toEqual([false, true, false]);
    expect(d.map((e) => e.querySelector(".crl")?.textContent)).toEqual(["Closed", "Open", "Never"]);
    expect(d[2]?.parentElement?.closest(".c9adv")).toBeNull();
    expect(d[2]?.parentElement?.parentElement?.classList.contains("c9adv")).toBe(false);
    expect(d[1]?.querySelector(".cri")?.getAttribute("icon")).toBe("mdi:x");
    expect(all(".c9adv .wbh").length).toBe(0);
  });

  it("hides a hero or block while its visibility does not hold", async () => {
    const { all, set } = await open(
      {
        w: {
          blocks: [
            {
              type: "list",
              entities: ["sensor.a"],
              visibility: [{ entity: "input_boolean.show", state: "on" }],
            },
          ],
        },
      },
      { "input_boolean.show": "off", "sensor.a": "1" },
    );
    expect(all(".wb")[0]?.hidden).toBe(true);
    set({ "input_boolean.show": "on" });
    expect(all(".wb")[0]?.hidden).toBe(false);
  });

  it("stops listening to its templates once it is closed", async () => {
    const unsub = vi.fn();
    const subscribeMessage = vi.fn(() => Promise.resolve(unsub));
    const sendMessagePromise = vi.fn(() => Promise.resolve(null));
    const drawn = vi.spyOn(Windows.prototype, "onRedraw");
    const { card, set } = await open(
      {
        w: {
          blocks: [
            {
              type: "list",
              entities: ["sensor.a"],
              visibility: [{ condition: "template", value_template: "{{ true }}" }],
            },
          ],
        },
      },
      { "sensor.a": "1" },
      { more: { connection: { subscribeMessage, sendMessagePromise } } },
    );
    expect(subscribeMessage).toHaveBeenCalledTimes(1);
    const draw = drawn.mock.calls[0]?.[0];
    card.windows.close();
    expect(unsub).toHaveBeenCalledTimes(1);
    draw?.();
    expect(unsub).toHaveBeenCalledTimes(1);
    set({ "sensor.a": "2" });
    expect(subscribeMessage).toHaveBeenCalledTimes(1);
  });
});

describe("a window's status line", () => {
  const RESET = {
    action: "perform-action",
    perform_action: "button.press",
    target: { entity_id: "button.reset" },
  };
  const START = { action: "toggle" };
  /** The actions the window hands to Home Assistant. */
  const actions = (card: EventTarget): unknown[] => {
    const got: unknown[] = [];
    card.addEventListener("hass-action", (e) => {
      got.push(e instanceof CustomEvent ? e.detail : null);
    });
    return got;
  };
  const rules = [
    { default: "All fine" },
    {
      entity: "binary_sensor.alarm",
      text: "Alarm",
      level: "critical",
      button: "Reset",
      protect: true,
      tap_action: RESET,
    },
    {
      entity: "sensor.power",
      above: 100,
      text: "Drying",
      value: "sensor.power",
      level: "info",
      button: "Start",
      tap_action: START,
    },
    {
      conditions: [{ entity: "input_boolean.door", state: "on" }],
      text: "Door",
      value: "sensor.door",
    },
  ];
  const states = {
    "binary_sensor.alarm": "off",
    "sensor.power": ["50", { unit_of_measurement: "W" }],
    "input_boolean.door": "off",
    "sensor.door": "open",
    "switch.go": "off",
    "button.reset": "unknown",
  } as const;

  it("says the default while no rule holds, with no action", async () => {
    const { q } = await open({ w: { status: rules } }, states);
    expect(q(".pnst span").textContent).toBe("All fine");
    expect(q(".pnst").className).toBe("pnst ok");
    expect(q(".pnal").hidden).toBe(true);
  });

  it("is hidden when there is nothing to say", async () => {
    const { q } = await open({ w: { status: [] } });
    expect(q(".pnst").hidden).toBe(true);
  });

  it("says the rule that holds with its value and unit, and a tap runs its action", async () => {
    const { q, set, card } = await open({ w: { status: rules } }, states);
    const got = actions(card);
    set({ "sensor.power": ["1820", { unit_of_measurement: "W" }] });
    expect(q(".pnst span").textContent).toMatch(/^Drying · 1[,.]?820 W$/);
    expect(q(".pnal").hidden).toBe(false);
    expect(q(".pnal").classList.contains("pnoff")).toBe(true);
    expect(q(".pnal b").textContent).toBe(q(".pnst span").textContent);
    const btn = q(".pnbtn");
    expect(btn.textContent).toBe("Start");
    btn.dispatchEvent(new MouseEvent("click", { detail: 1 }));
    expect(got).toEqual([]);
    btn.dispatchEvent(new MouseEvent("click", { detail: 0 }));
    press(btn);
    const go = { config: { tap_action: START }, action: "tap" };
    expect(got).toEqual([go, go]);
  });

  it("joins a value without a unit with a colon", async () => {
    const { q, set } = await open({ w: { status: rules } }, states);
    set({ "input_boolean.door": "on" });
    expect(q(".pnst span").textContent).toBe("Door: open");
    expect(q(".pnst").className).toBe("pnst att");
    expect(q(".pnal").hidden).toBe(true);
  });

  it("runs a protected rule's action on a hold, and ignores a tap", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const p = open({ w: { status: rules } }, states);
    await vi.runAllTimersAsync();
    const { q, set, card } = await p;
    const got = actions(card);
    set({ "binary_sensor.alarm": "on" });
    expect(q(".pnst span").textContent).toBe("Alarm");
    expect(q(".pnst").className).toBe("pnst bad");
    const btn = q(".pnbtn");
    expect(btn.textContent).toBe("Reset");
    press(btn);
    btn.dispatchEvent(new MouseEvent("click", { detail: 0 }));
    expect(got).toEqual([]);
    hold(btn);
    expect(got).toEqual([{ config: { tap_action: RESET }, action: "tap" }]);
  });

  it("shows no button for a rule without an action, and runs an unprotected one on a tap, not a hold", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = [
      { entity: "binary_sensor.a", text: "A", button: "Go", tap_action: { action: "fly" } },
      { entity: "binary_sensor.b", text: "B", button: "Go", tap_action: START },
    ];
    const p = open({ w: { status: r } }, { "binary_sensor.a": "on" });
    await vi.runAllTimersAsync();
    const { q, set, card } = await p;
    const got = actions(card);
    const btn = q(".pnbtn");
    expect(q(".pnal").hidden).toBe(true);
    hold(btn);
    press(btn);
    expect(got).toEqual([]);
    set({ "binary_sensor.a": "off", "binary_sensor.b": "on" });
    vi.advanceTimersByTime(100);
    expect(q(".pnal").hidden).toBe(false);
    hold(btn);
    expect(got).toEqual([]);
    press(btn);
    vi.advanceTimersByTime(100);
    expect(got).toEqual([{ config: { tap_action: START }, action: "tap" }]);
  });
});

describe("a window's status button without words of its own", () => {
  it("is named by what its action does, and not shown where the card does not know", async () => {
    const turnOn = {
      action: "perform-action",
      perform_action: "switch.turn_on",
      target: { entity_id: "switch.unit" },
    };
    const r = [
      { entity: "binary_sensor.a", text: "Off", tap_action: turnOn },
      { entity: "binary_sensor.b", text: "B", tap_action: { action: "navigate" } },
    ];
    const { q, set } = await open({ w: { status: r } }, { "binary_sensor.a": "on" });
    expect(q(".pnal").hidden).toBe(false);
    expect(q(".pnbtn").textContent).toBe("Turn on");
    set({ "binary_sensor.a": "off", "binary_sensor.b": "on" });
    expect(q(".pnal").hidden).toBe(true);
  });
});

describe("a window's signal", () => {
  it("is hidden without an entity, and opens nothing", async () => {
    const { q, card } = await open({ w: {} });
    const more = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    expect(q(".wsig").hidden).toBe(true);
    q(".wsig").click();
    expect(more).not.toHaveBeenCalled();
  });

  it("shows how well it is heard in five bars, and a tap opens it", async () => {
    const { q, card, set } = await open(
      { w: { signal: { entity: "sensor.rssi", min: -90, max: -30, lost: "binary_sensor.lost" } } },
      { "sensor.rssi": "-30", "binary_sensor.lost": "off" },
    );
    const sig = q(".wsig");
    expect(sig.hidden).toBe(false);
    expect([...sig.querySelectorAll("rect.on")].length).toBe(5);
    expect(sig.title).toBe("Signal -30 of -30");
    expect(sig.getAttribute("aria-label")).toBe(sig.title);
    set({ "sensor.rssi": "-90" });
    expect([...sig.querySelectorAll("rect.on")].length).toBe(1);
    expect(sig.classList.contains("low")).toBe(true);
    set({ "sensor.rssi": "unavailable" });
    expect(sig.classList.contains("na")).toBe(true);
    expect(sig.title).toBe("Signal unknown");
    set({ "sensor.rssi": "-50", "binary_sensor.lost": "on" });
    expect([...sig.querySelectorAll("rect.on")].length).toBe(0);
    expect(sig.classList.contains("lost")).toBe(true);
    expect(sig.classList.contains("low")).toBe(false);
    expect(sig.title).toBe("No signal");
    const more = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    sig.click();
    expect(more).toHaveBeenCalledWith("sensor.rssi");
  });

  it("takes an entity alone, with a range of 0 to 5", async () => {
    const { q } = await open({ w: { signal: "sensor.bars" } }, { "sensor.bars": "3" });
    expect(q(".wsig").title).toBe("Signal 3 of 5");
    expect([...q(".wsig").querySelectorAll("rect.on")].length).toBe(3);
  });
});

describe("a window with tabs", () => {
  const tabs = {
    w: {
      signal: "sensor.sig",
      tabs: [
        { title: "One", blocks: [{ type: "list", entities: ["sensor.one"] }], badge: "mine" },
        { title: "Two", car: "car2", signal: "sensor.sig2", badge: "blank" },
        { key: "k3", badge: "dotless" },
        { badge: "toString" },
      ],
    },
  };
  const states = { "sensor.one": "1", "sensor.sig": "1", "sensor.sig2": "4" };
  registerParts({
    badges: {
      mine: () => ["on", "42"],
      blank: () => null,
      dotless: () => [null, ""],
    },
  });

  it("builds only the chosen tab, its badge beside its title", async () => {
    const { q, all, card } = await open(tabs, states);
    const btns = all(".wtabs button");
    expect(btns.map((b) => b.dataset.k)).toEqual(["0", "car2", "k3", "3"]);
    expect(btns.map((b) => b.querySelector("span")?.textContent)).toEqual(["One", "Two", "", ""]);
    expect(btns.map((b) => b.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(btns.map((b) => b.querySelector("i")?.className)).toEqual([
      "dot on",
      "dot none",
      "dot none",
      "dot none",
    ]);
    expect(btns[0]?.querySelector("small")?.textContent).toBe("42");
    expect(q(".wtabs").hidden).toBe(false);
    expect(all(".wtabp .wb").length).toBe(1);
    expect(card.windows.key).toBe("window:w:0");
    expect(q(".wsig").title).toBe("Signal 1 of 5");
  });

  it("opens another tab on a tap, with its own signal", async () => {
    const { q, all, card } = await open(tabs, states);
    all(".wtabs button")[1]?.click();
    expect(card.windows.key).toBe("window:w:car2");
    expect(all(".wtabp .wb").length).toBe(0);
    expect(q(".wtabs .cur").dataset.k).toBe("car2");
    expect(q(".wsig").title).toBe("Signal 4 of 5");
    all(".wtabs button")[2]?.click();
    expect(q(".wsig").title).toBe("Signal 1 of 5");
  });

  it("opens on the tab asked for, else on the first", async () => {
    const a = await open(tabs, states, { tab: "k3" });
    expect(a.q(".wtabs .cur").dataset.k).toBe("k3");
    const b = await open(tabs, states, { tab: "nope" });
    expect(b.q(".wtabs .cur").dataset.k).toBe("0");
  });

  it("hides the bar of a single tab", async () => {
    const { q } = await open({ w: { tabs: [{ title: "Only" }, "not a tab"] } });
    expect(q(".wtabs").hidden).toBe(true);
  });
});

describe("what the parts of a window use", () => {
  it("cannot work without Home Assistant", () => {
    const c = kit(new HouseView());
    expect(() => c.h()).toThrow("house-view-card: a window without Home Assistant");
    const result = (f: () => unknown): unknown => f();
    expect(result(c.redraw)).toBeUndefined();
  });

  it("words numbers and times as the user's profile says", () => {
    const card = new HouseView();
    card._hass = fakeHass({}, { locale: { language: "da", time_format: "12" } });
    const c = kit(card);
    expect(c.L()).toBe("da");
    expect(c.hour12()).toBe(true);
    expect(c.nf(1.5, 1)).toBe("1,5");
    expect(c.nf(NaN)).toBe("–");
    card._hass = fakeHass({}, { locale: { language: "en", time_format: "24" } });
    expect(c.hour12()).toBe(false);
    card._hass = fakeHass({});
    expect(c.hour12()).toBeUndefined();
    expect(c.L()).toEqual([]);
  });

  it("reads states, labels and values", () => {
    const card = new HouseView();
    card._hass = fakeHass({
      "sensor.t": ["2026-01-01T00:00:00Z", { device_class: "timestamp" }],
      "sensor.n": ["12.5", { friendly_name: "Power", unit_of_measurement: "W" }],
      "sensor.u": "unknown",
      "light.l": "on",
    });
    const fmt = vi.spyOn(card, "_fmt").mockImplementation((id) => `fmt ${String(id)}`);
    const c = kit(card);
    expect(c.st("")).toBeUndefined();
    expect(c.st(3)).toBeUndefined();
    expect(c.num("sensor.n")).toBe(12.5);
    expect(c.num("sensor.u")).toBeNaN();
    expect(c.on("light.l")).toBe(true);
    expect(c.ok("sensor.u")).toBe(false);
    expect(c.ok("sensor.none")).toBe(false);
    expect(c.ok("sensor.n")).toBe(true);
    expect(c.label({ entity: "sensor.n" })).toBe("Power");
    expect(c.label({ entity: "sensor.u" })).toBe("sensor.u");
    expect(c.label({ label: "Mine", entity: "sensor.n" })).toBe("Mine");
    expect(c.label({})).toBe("");
    expect(c.fmt(4)).toBe("fmt null");
    expect(c.show("sensor.n")).toBe("fmt sensor.n");
    expect(c.show("sensor.t")).toMatch(/ago|\d/);
    expect(fmt).toHaveBeenCalledWith(null, "–");
    expect(c.val("sensor.n", 0)).toEqual(["13", "W"]);
    const el = document.createElement("b");
    c.set(el, null);
    expect(el.textContent).toBe("");
    c.set(el, 3);
    expect(el.textContent).toBe("3");
    c.set(null, 3);
  });

  it("warns once of a condition it does not support, and asks the screen of a media query", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const card = new HouseView();
    card._hass = fakeHass({}, { user: { id: "u1", name: "Ann" } });
    const c = kit(card);
    expect(c.holds([{ condition: "weird" }], true)).toBe(false);
    expect(c.holds([{ condition: "weird" }], true)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    expect(c.holds([{ condition: "screen", media_query: "(min-width: 1px)" }], false)).toBe(true);
    expect(c.holds([{ condition: "user", users: ["u1"] }], false)).toBe(true);
  });

  it("asks Home Assistant about a template, and draws again when its answer changes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let answer: ((m: unknown) => void) | undefined;
    const subscribeMessage = vi.fn<
      (cb: (m: unknown) => void, msg: unknown) => Promise<() => undefined>
    >((cb) => {
      answer = cb;
      return Promise.resolve(() => undefined);
    });
    const card = new HouseView();
    card._hass = fakeHass(
      {},
      {
        user: { id: "u1", name: "Ann" },
        connection: { subscribeMessage, sendMessagePromise: () => Promise.resolve(null) },
      },
    );
    const c = kit(card);
    const redraw = vi.fn();
    c.onChange(redraw);
    const q = [{ condition: "template", value_template: "{{ x }}" }];
    expect(c.holds(q, false)).toBe(false);
    expect(subscribeMessage.mock.calls[0]?.[1]).toEqual({
      type: "render_template",
      template: "{{ x }}",
      variables: { user: "Ann" },
    });
    answer?.({ result: "on" });
    expect(redraw).toHaveBeenCalledTimes(1);
    answer?.({ result: true });
    expect(redraw).toHaveBeenCalledTimes(1);
    answer?.("nonsense");
    expect(redraw).toHaveBeenCalledTimes(2);
    expect(c.holds(q, false)).toBe(false);
    expect(subscribeMessage).toHaveBeenCalledTimes(1);
    c.done();
    c.done();
    const next = kit(card);
    const failing = vi.fn(() => Promise.reject(new Error("refused")));
    card._hass = fakeHass(
      {},
      {
        connection: { subscribeMessage: failing, sendMessagePromise: () => Promise.resolve(null) },
      },
    );
    expect(next.holds([{ condition: "template", value_template: "{{ y }}" }], true)).toBe(false);
    await settle();
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: windows: a template condition failed",
      expect.any(Error),
    );
    card._hass = fakeHass({});
    expect(next.holds([{ condition: "template", value_template: "{{ z }}" }], true)).toBe(false);
  });

  it("words a choice as Home Assistant translates it, else readably", () => {
    const card = new HouseView();
    card._hass = fakeHass(
      { "select.mode": "eco" },
      { formatEntityState: (_s, v) => `T ${String(v)}` },
    );
    const c = kit(card);
    expect(optText(c, "select.mode", "eco")).toBe("T eco");
    expect(optText(c, "select.none", "high_speed")).toBe("High speed");
    card._hass = fakeHass(
      { "select.mode": "eco" },
      {
        formatEntityState: () => {
          throw new Error("old");
        },
      },
    );
    expect(optText(c, "select.mode", "eco")).toBe("Eco");
  });

  it("draws a picture as an icon, an image, a logo, a tinted icon or an entity's own", async () => {
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    card._hass = fakeHass({
      "person.a": ["home", { entity_picture: "/a.png" }],
      "sensor.b": ["1", { icon: "mdi:b" }],
      "sensor.c": "1",
    });
    const brand = vi.spyOn(card.icons, "brandImg").mockImplementation(() => undefined);
    const tint = vi.spyOn(card.icons, "tint").mockImplementation(() => undefined);
    const c = kit(card);
    const root = document.createElement("div");
    const vals = [
      "mdi:x",
      "/local/x.png",
      "https://x/y.png",
      "brand:acme",
      "tint:/local/t.svg",
      "person.a",
      "sensor.b",
      "sensor.c",
      "",
    ];
    render(
      vals.map((v) => pic(v, "k")),
      root,
    );
    fillPics(c, root);
    fillPics(c, root);
    expect(root.querySelector("ha-icon.k")?.getAttribute("icon")).toBe("mdi:x");
    expect(
      [...root.querySelectorAll("img.wpic.k")].map((e) => e.getAttribute("src") ?? "logo"),
    ).toEqual(["/local/x.png", "https://x/y.png", "logo"]);
    expect(brand).toHaveBeenCalledTimes(2);
    expect(tint).toHaveBeenCalledTimes(2);
    expect(root.querySelector("[data-tint]")?.getAttribute("data-tint")).toBe("/local/t.svg");
    expect(root.querySelector('[data-pe="person.a"] img')?.getAttribute("src")).toBe("/a.png");
    expect(root.querySelector('[data-pe="sensor.b"] ha-icon')?.getAttribute("icon")).toBe("mdi:b");
    expect(root.querySelector('[data-pe="sensor.c"] ha-icon')?.getAttribute("icon")).toBe(
      card.icons.of("no_icon"),
    );
  });
});
