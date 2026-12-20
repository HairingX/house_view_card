import { afterEach, describe, expect, it, vi } from "vitest";
import { hold, open, press, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { CONFIG, REGISTRIES, ROOMS_MANIFEST, STATES, mountRooms } from "../fixtures/rooms.ts";
import { settle } from "../fixtures/card.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** A window of these blocks. */
const win = (
  blocks: readonly unknown[],
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<Opened> => open({ w: { blocks } }, states);

/** Holds a finger down on the card, so Home Assistant's updates wait. */
const fingerDown = (w: Opened): void => {
  w.card.shadowRoot
    ?.querySelector(".box")
    ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
};

const svc = (domain: string, service: string, data: unknown): unknown => ({
  domain,
  service,
  data,
});

/** The value, or a failed test when there is none. */
function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("nothing there");
  return value;
}

describe("the tiles block", () => {
  it("shows each value with its unit, label, second value and warning, and a tap opens it", async () => {
    const w = await win(
      [
        {
          type: "tiles",
          items: [
            {
              entity: "sensor.power",
              icon: "mdi:flash",
              precision: 1,
              secondary: "sensor.seen",
              secondary_label: "Seen",
              warn_if: [{ entity: "sensor.power", above: 1000 }],
            },
            "sensor.mode",
            { label: "no entity" },
          ],
        },
      ],
      {
        "sensor.power": ["1234.56", { unit_of_measurement: "W", friendly_name: "Power" }],
        "sensor.seen": ["2026-01-01T00:00:00Z", { device_class: "timestamp" }],
        "sensor.mode": ["eco", { friendly_name: "Mode" }],
      },
    );
    const tiles = w.all(".c9s");
    expect(tiles.length).toBe(2);
    expect(tiles[0]?.querySelector("b")?.textContent).toMatch(/^1[,.]?234[.,]6W$/);
    expect(tiles[0]?.querySelector("b span")?.textContent).toBe("W");
    expect(tiles[0]?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:flash");
    expect(tiles[0]?.querySelector("small")?.textContent).toBe("Power");
    expect(tiles[0]?.querySelector(".sec")?.textContent).toMatch(/^Seen /);
    expect(tiles[0]?.classList.contains("att")).toBe(true);
    expect(tiles[1]?.querySelector("b")?.textContent).toBe("eco");
    expect(tiles[1]?.querySelector(".sec")).toBeNull();
    const b = tiles[0]?.querySelector("b");
    w.set({ "sensor.mode": ["eco", { friendly_name: "Mode" }] });
    expect(tiles[0]?.querySelector("b")).toBe(b);
    w.set({ "sensor.power": ["5", { unit_of_measurement: "W", friendly_name: "Power" }] });
    expect(tiles[0]?.classList.contains("att")).toBe(false);
    const more = vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);
    tiles[1]?.click();
    expect(more).toHaveBeenCalledWith("sensor.mode");
  });

  it("makes a number that does not fit smaller, never below 12 px", async () => {
    const seen: { cb: () => void; el: Element }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly cb: () => void) {}
        observe(el: Element): void {
          seen.push({ cb: this.cb, el });
        }
        disconnect(): void {
          /* nothing to stop */
        }
      },
    );
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(0);
    const scroll = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400);
    const w = await win([{ type: "tiles", items: ["sensor.a"] }], { "sensor.a": "123456" });
    const n = w.q(".c9s b");
    expect(n.style.fontSize).toBe("");
    width.mockReturnValue(100);
    n.style.fontSize = "20px";
    for (const s of seen) if (s.el.classList.contains("c9stats")) s.cb();
    expect(n.style.fontSize).toBe("12px");
    scroll.mockReturnValue(100);
    for (const s of seen) if (s.el.classList.contains("c9stats")) s.cb();
    expect(n.style.fontSize).toBe("");
  });
});

describe("the levels block", () => {
  const fan = {
    "select.fan": ["low", { options: ["off", "low", "high", "manual"] }],
    "number.speed": ["40", { min: 10, max: 90, step: 5, unit_of_measurement: "%" }],
    "sensor.rpm": ["1200", { unit_of_measurement: "rpm" }],
    "sensor.flow": ["80.4", { unit_of_measurement: "m³/h" }],
    "input_boolean.stop": "off",
    "input_boolean.lock": "off",
  } as const;
  const block = {
    type: "levels",
    entity: "select.fan",
    label: "Fan",
    icon: "mdi:fan",
    names: { high: "Boost" },
    manual: { option: "manual", entity: "number.speed" },
    speeds: ["sensor.rpm", { entity: "sensor.flow", label: "Flow", precision: 0 }, 3],
    stopped_if: [{ entity: "input_boolean.stop", state: "on" }],
    disabled_if: [{ entity: "input_boolean.lock", state: "on" }],
  };

  it("shows a select's choices as rising bars, the chosen lit, and its speeds", async () => {
    const w = await win([block], fan);
    const bars = w.all(".bars button");
    expect(bars.map((b) => b.dataset.o)).toEqual(["off", "low", "high"]);
    expect(bars.map((b) => b.querySelector("span")?.textContent)).toEqual(["Off", "Low", "Boost"]);
    expect(bars.map((b) => b.className)).toEqual(["fill", "on", ""]);
    expect(bars[1]?.getAttribute("aria-checked")).toBe("true");
    expect(bars[0]?.querySelector("i")?.getAttribute("style")).toBe("--h:18%");
    expect(w.q(".nfh b").textContent).toBe("Fan Low");
    expect(w.q(".nfh ha-icon").getAttribute("icon")).toBe("mdi:fan");
    expect(w.q(".nilfan small").textContent).toMatch(/^1[,.]?200 rpm · Flow 80 m³\/h$/);
    expect(w.q(".nilfan").classList.contains("idle")).toBe(false);
    expect(w.q(".nilfan").style.getPropertyValue("--fs")).toBe("2.6s");
    w.set({ "input_boolean.stop": "on" });
    expect(w.q(".nilfan").classList.contains("idle")).toBe(true);
  });

  it("chooses a bar on a tap, but not the one chosen, nor while locked", async () => {
    const w = await win([block], fan);
    const bars = w.all(".bars button");
    bars[2]?.click();
    bars[1]?.click();
    w.q(".nfh").click();
    w.q(".nfh b").firstChild?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(w.calls).toEqual([
      svc("select", "select_option", { entity_id: "select.fan", option: "high" }),
    ]);
    w.set({ "input_boolean.lock": "on" });
    expect(bars.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    bars[0]?.click();
    expect(w.calls.length).toBe(1);
  });

  it("sets the speed by hand with a slider, which also chooses the manual choice", async () => {
    const w = await win([block], fan);
    const rg = w.q(".nfm input") as HTMLInputElement;
    expect([rg.min, rg.max, rg.step, rg.value]).toEqual(["10", "90", "5", "40"]);
    expect(w.q(".nfm span").textContent).toBe("Manual");
    expect(w.q(".nfm").classList.contains("on")).toBe(false);
    rg.value = "60";
    rg.dispatchEvent(new Event("input"));
    expect(w.q(".nfm b").textContent).toBe("60 %");
    rg.dispatchEvent(new Event("change"));
    expect(w.calls).toEqual([
      svc("number", "set_value", { entity_id: "number.speed", value: 60 }),
      svc("select", "select_option", { entity_id: "select.fan", option: "manual" }),
    ]);
    w.set({ "select.fan": ["manual", { options: ["off", "low", "high", "manual"] }] });
    expect(w.q(".nfm").classList.contains("on")).toBe(true);
    expect(w.q(".fv").textContent).toBe("Manual · 40 %");
    rg.dispatchEvent(new Event("change"));
    expect(w.calls.length).toBe(3);
  });

  it("leaves the slider alone while it has the focus, and greys it while it can't be set", async () => {
    const w = await win([block], fan);
    const rg = w.q(".nfm input") as HTMLInputElement;
    rg.focus();
    w.set({ "number.speed": ["70", { min: 0, max: 100, unit_of_measurement: "%" }] });
    expect(rg.max).toBe("90");
    rg.blur();
    w.set({ "number.speed": ["unknown", {}] });
    expect([rg.min, rg.max, rg.step]).toEqual(["0", "100", "1"]);
    expect(rg.disabled).toBe(true);
  });

  it("greys the slider of a number Home Assistant does not have", async () => {
    const w = await win([{ ...block, manual: { entity: "number.none" } }], fan);
    const rg = w.q(".nfm input") as HTMLInputElement;
    expect(rg.disabled).toBe(true);
    expect([rg.min, rg.max]).toEqual(["0", "100"]);
  });

  it("writes a value of a slider without a unit alone", async () => {
    const w = await win(
      [{ type: "levels", entity: "number.lvl", manual: { entity: "number.raw", label: "Own" } }],
      { "number.lvl": ["1", { min: 0, max: 2 }], "number.raw": "5" },
    );
    const rg = w.q(".nfm input") as HTMLInputElement;
    expect(w.q(".nfm span").textContent).toBe("Own");
    rg.value = "7";
    rg.dispatchEvent(new Event("input"));
    expect(w.q(".nfm b").textContent).toBe("7");
    rg.dispatchEvent(new Event("change"));
    expect(w.calls).toEqual([svc("number", "set_value", { entity_id: "number.raw", value: 7 })]);
  });

  it("shows a number's steps and sets one", async () => {
    const w = await win([{ type: "levels", entity: "number.lvl", manual: { option: "x" } }], {
      "number.lvl": ["1.0004", { min: 0, max: 2 }],
    });
    expect(w.all(".nfm").length).toBe(0);
    expect(w.q(".nfh b").textContent).toBe("Level 1");
    w.all(".bars button")[2]?.click();
    expect(w.calls).toEqual([svc("number", "set_value", { entity_id: "number.lvl", value: 2 })]);
  });

  it("shows a climate entity's fan modes and sets one", async () => {
    const w = await win([{ type: "levels", entity: "climate.ac" }], {
      "climate.ac": ["cool", { fan_modes: ["auto", "low"], fan_mode: "auto" }],
    });
    expect(w.q(".nilfan").classList.contains("idle")).toBe(true);
    w.all(".bars button")[1]?.click();
    expect(w.calls).toEqual([
      svc("climate", "set_fan_mode", { entity_id: "climate.ac", fan_mode: "low" }),
    ]);
  });

  it("shows the state alone, greyed, when it has no choices, and nothing without the entity", async () => {
    const w = await win([{ type: "levels", entity: "fan.x" }], { "fan.x": "on" });
    const bars = w.all(".bars button") as HTMLButtonElement[];
    expect(bars.map((b) => [b.dataset.o, b.disabled])).toEqual([["on", true]]);
    w.set({ "fan.x": "unavailable" });
    const v = await win([{ type: "levels", entity: "select.none" }]);
    expect(v.all(".bars button").length).toBe(0);
    expect(v.q(".fv").textContent).toBe("–");
  });
});

describe("the options and stepper blocks", () => {
  it("show a select as a row of choices, the quiet ones not lit, and choose one", async () => {
    const opts = ["off", "a", "b"];
    const w = await win(
      [
        { type: "options", entity: "select.p", label: "Prog", options: { a: "Alpha" } },
        { type: "options", entity: "input_select.q", quiet: ["b"] },
      ],
      {
        "select.p": ["off", { options: opts }],
        "input_select.q": ["b", { options: ["a", "b", "c", "d", "e", "f", "g"] }],
      },
    );
    const [p, q] = w.all(".lnopt");
    expect(p?.querySelector("span")?.textContent).toBe("Prog");
    expect(p?.querySelector(".sgx")?.className).toBe("sgx few");
    expect(q?.querySelector(".sgx")?.className).toBe("sgx many");
    const pb = [...(p?.querySelectorAll("button") ?? [])];
    expect(pb.map((b) => b.textContent)).toEqual(["Off", "Alpha", "B"]);
    expect(pb.map((b) => b.className)).toEqual(["on quiet", "", ""]);
    expect(q?.querySelector(".on")?.className).toBe("on quiet");
    pb[1]?.click();
    pb[0]?.click();
    (p?.querySelector("span") as HTMLElement).click();
    expect(w.calls).toEqual([
      svc("select", "select_option", { entity_id: "select.p", option: "a" }),
    ]);
    w.set({ "select.p": ["unavailable", { options: opts }] });
    expect(pb.every((b) => b.disabled)).toBe(true);
    pb[2]?.click();
    expect(w.calls.length).toBe(1);
  });

  it("show a number with − and +, kept within its bounds, as the block says", async () => {
    const w = await win(
      [
        { type: "stepper", entity: "number.t", label: "Target" },
        { type: "group", blocks: [], items: [{ entity: "input_number.u", as: "stepper" }] },
      ],
      {
        "number.t": ["20", { min: 10, max: 20.5, step: 0.5, unit_of_measurement: "°C" }],
        "input_number.u": ["3", { min: 0, max: 5 }],
      },
    );
    const [t, u] = w.all(".lnopt.row");
    expect(t?.querySelector("span")?.textContent).toBe("Target");
    expect(t?.querySelector("b")?.textContent).toBe("20.0 °C");
    expect(u?.querySelector("b")?.textContent).toBe("3");
    const [minus, plus] = [...(t?.querySelectorAll<HTMLButtonElement>(".c7st") ?? [])];
    plus?.click();
    minus?.click();
    need(t?.querySelector<HTMLElement>("b")).click();
    expect(w.calls).toEqual([
      svc("number", "set_value", { entity_id: "number.t", value: 20.5 }),
      svc("number", "set_value", { entity_id: "number.t", value: 19.5 }),
    ]);
    w.set({ "number.t": ["20.5", { min: 10, max: 20.5, step: 0.5 }] });
    expect(plus?.disabled).toBe(true);
    plus?.click();
    expect(w.calls.length).toBe(2);
  });

  it("send nothing when the number is gone by the time the finger lifts", async () => {
    const w = await win([{ type: "stepper", entity: "number.t" }], {
      "number.t": ["2", { min: 0, max: 5 }],
    });
    fingerDown(w);
    w.set({ "number.t": "unknown" });
    w.q('.c7st[data-d="1"]').click();
    w.set({ "number.t": null });
    w.q('.c7st[data-d="1"]').click();
    expect(w.calls).toEqual([]);
  });

  it("steps by one without a step, and shows none for a number Home Assistant lacks", async () => {
    const w = await win(
      [
        { type: "stepper", entity: "input_number.u" },
        { type: "stepper", entity: "number.none" },
      ],
      { "input_number.u": ["3", { min: 0, max: 5 }] },
    );
    w.q('.c7st[data-d="1"]').click();
    expect(w.calls).toEqual([
      svc("input_number", "set_value", { entity_id: "input_number.u", value: 4 }),
    ]);
    const none = w.all(".lnopt.row")[1];
    expect(none?.querySelector("b")?.textContent).toBe("–");
    expect(none?.querySelector("span")?.textContent).toBe("number.none");
  });
});

describe("the switches and group blocks", () => {
  it("toggle a switch with its time since, greyed while locked or unavailable", async () => {
    const w = await win(
      [
        { type: "switches", entities: ["switch.a", "input_boolean.b"] },
        {
          type: "group",
          title: "Program",
          disabled_if: [{ entity: "input_boolean.lock", state: "on" }],
          items: [
            "switch.c",
            { entity: "switch.d", disabled_if: [{ entity: "input_boolean.lock", state: "off" }] },
          ],
        },
      ],
      {
        "switch.a": "on",
        "input_boolean.b": "off",
        "switch.c": "on",
        "switch.d": "on",
        "input_boolean.lock": "on",
      },
    );
    vi.spyOn(w.card.markers, "since").mockReturnValue("since 1 h");
    w.set({ "switch.a": ["on", { friendly_name: "A" }] });
    const rows = w.all(".c7sw");
    expect(rows.map((r) => r.querySelector("em")?.textContent)).toEqual([
      "A",
      "input_boolean.b",
      "switch.c",
      "switch.d",
    ]);
    expect(rows[0]?.querySelector(".sn")?.textContent).toBe("since 1 h");
    expect(rows.map((r) => r.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "true",
      "true",
    ]);
    expect(rows.map((r) => r.classList.contains("dis"))).toEqual([false, false, true, false]);
    expect(w.q(".wgrp .wbh").textContent).toBe("Program");
    for (const r of rows) r.click();
    expect(w.calls).toEqual([
      svc("homeassistant", "turn_off", { entity_id: "switch.a" }),
      svc("homeassistant", "turn_on", { entity_id: "input_boolean.b" }),
      svc("homeassistant", "turn_off", { entity_id: "switch.d" }),
    ]);
  });
});

describe("the lamps block", () => {
  it("shows each lamp's state and brightness; a tap switches it, a hold opens it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const p = win([{ type: "lamps", entities: ["light.a", "light.b", "light.c", "light.d"] }], {
      "light.a": ["on", { brightness: 128, friendly_name: "A" }],
      "light.b": "on",
      "light.c": "off",
      "light.d": "unavailable",
    });
    await vi.runAllTimersAsync();
    const w = await p;
    const more = vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);
    const ts = w.all(".lmp");
    expect(ts.map((t) => t.querySelector("small")?.textContent)).toEqual([
      "On · 50 %",
      "On",
      "Off",
      "Unavailable",
    ]);
    expect(ts.map((t) => t.className)).toEqual(["lmp on", "lmp on", "lmp", "lmp dis"]);
    expect(ts[0]?.querySelector("b")?.textContent).toBe("A");
    expect(ts[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(ts[0]?.querySelector(".lmpi svg")).not.toBeNull();
    press(need(ts[0]));
    press(need(ts[2]));
    press(need(ts[3]));
    expect(w.calls).toEqual([
      svc("homeassistant", "turn_off", { entity_id: "light.a" }),
      svc("homeassistant", "turn_on", { entity_id: "light.c" }),
    ]);
    hold(need(ts[1]));
    expect(more).toHaveBeenCalledWith("light.b");
    w.q(".lmpall").click();
    expect(w.calls.at(-1)).toEqual(
      svc("homeassistant", "turn_off", { entity_id: ["light.a", "light.b"] }),
    );
    expect(w.all(".lmpgo").length).toBe(0);
  });

  it("turns nothing off when every lamp went off while the finger was down", async () => {
    const w = await win([{ type: "lamps", entities: ["light.a"] }], { "light.a": "on" });
    expect((w.q(".lmpall") as HTMLButtonElement).disabled).toBe(false);
    fingerDown(w);
    w.set({ "light.a": "off" });
    w.q(".lmpall").click();
    expect(w.calls).toEqual([]);
  });

  it("gives Home Assistant's state icon its lamp, and opens the room it is in", async () => {
    if (!customElements.get("ha-state-icon"))
      customElements.define("ha-state-icon", class extends HTMLElement {});
    const { card } = await mountRooms(
      {
        ...CONFIG,
        windows: {
          w: { blocks: [{ type: "lamps", room: "kitchen", entities: ["light.ceiling"] }] },
        },
      },
      STATES,
      REGISTRIES,
      ROOMS_MANIFEST,
    );
    await card.windows.openNamed("w", undefined);
    await settle();
    const root = card.shadowRoot;
    const si = root?.querySelector(".lmpi ha-state-icon") as
      (HTMLElement & { stateObj?: unknown; hass?: unknown }) | null;
    expect(si?.stateObj).toBe(card._hass?.states["light.ceiling"]);
    expect(si?.hass).toBe(card._hass);
    const go = root?.querySelector<HTMLElement>(".lmpgo");
    expect(go?.textContent).toBe("Open Kitchen");
    const soon = vi.spyOn(card.rooms, "openSoon").mockImplementation(() => undefined);
    go?.click();
    expect(soon).toHaveBeenCalledWith(card.rooms.list?.find((r) => r.id === "kitchen"));
    expect(root?.querySelector(".sheet")).toBeNull();
  });
});

describe("the buttons block", () => {
  it("presses a button, runs a script or scene, toggles anything else", async () => {
    const w = await win(
      [
        {
          type: "buttons",
          entities: [
            { entity: "button.go", icon: "mdi:play" },
            "script.s",
            "scene.c",
            "switch.w",
            "switch.gone",
            { entity: "input_button.lock", disabled_if: [{ entity: "switch.w", state: "on" }] },
          ],
        },
      ],
      {
        "button.go": "unknown",
        "script.s": "off",
        "scene.c": "unknown",
        "switch.w": "off",
        "input_button.lock": "unavailable",
      },
    );
    const bs = w.all(".qs") as HTMLButtonElement[];
    expect(bs.map((b) => b.disabled)).toEqual([false, false, false, false, true, true]);
    expect(bs[0]?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:play");
    for (const b of bs.slice(0, 4)) b.click();
    expect(w.calls).toEqual([
      svc("button", "press", { entity_id: "button.go" }),
      svc("script", "turn_on", { entity_id: "script.s" }),
      svc("scene", "turn_on", { entity_id: "scene.c" }),
      svc("homeassistant", "turn_on", { entity_id: "switch.w" }),
    ]);
    w.set({ "switch.w": "on" });
    expect(bs[3]?.classList.contains("on")).toBe(true);
    bs[3]?.click();
    expect(w.calls.at(-1)).toEqual(svc("homeassistant", "turn_off", { entity_id: "switch.w" }));
  });

  it("runs a protected one only on a hold", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const p = win([{ type: "buttons", entities: [{ entity: "button.wipe", protect: true }] }], {
      "button.wipe": "unknown",
    });
    await vi.runAllTimersAsync();
    const w = await p;
    const b = w.q(".qs.hold");
    expect(b.querySelector("small")?.textContent).toBe("Hold");
    press(b);
    expect(w.calls).toEqual([]);
    hold(b);
    expect(w.calls).toEqual([svc("button", "press", { entity_id: "button.wipe" })]);
  });
});

describe("the list block", () => {
  it("shows each entity's name and value, and a tap opens it", async () => {
    const w = await win(
      [{ type: "list", entities: [{ entity: "sensor.a", label: "A", icon: "mdi:a" }] }],
      {
        "sensor.a": "on",
      },
    );
    vi.spyOn(w.card, "_fmt").mockReturnValue("On");
    w.set({ "sensor.a": "on " });
    expect(w.q(".wlist .crl").textContent).toBe("A");
    expect(w.q(".wlist .crv").textContent).toBe("On");
    expect(w.q(".wlist .cri").getAttribute("icon")).toBe("mdi:a");
    const more = vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);
    w.q(".wlist .cr").click();
    expect(more).toHaveBeenCalledWith("sensor.a");
  });
});

describe("the settings block", () => {
  const states = {
    "number.n": ["5", { min: 0, max: 10, step: 0.5, unit_of_measurement: "min" }],
    "number.free": "5",
    "switch.s": ["on", { friendly_name: "Child lock" }],
    "button.b": "unknown",
    "select.m": "eco",
    "sensor.t": ["2026-01-01T00:00:00Z", { device_class: "timestamp" }],
    "sensor.d": "2026-01-01",
    "sensor.v": "12",
  } as const;
  const ids = Object.keys(states);

  it("is folded away under its title", async () => {
    const w = await win([{ type: "settings", title: "More", icon: "mdi:cog", entities: [] }]);
    expect(w.q("details.pnset .crl").textContent).toBe("More");
    expect(w.q("details.pnset .cri").getAttribute("icon")).toBe("mdi:cog");
    const v = await win([{ type: "settings", entities: [] }]);
    expect(v.q("details.pnset .crl").textContent).toBe("Settings");
  });

  it("shows each row as its entity suits, with since when for a word", async () => {
    const w = await win([{ type: "settings", entities: ids }], states);
    vi.spyOn(w.card.markers, "since").mockReturnValue("since now");
    vi.spyOn(w.card, "_fmt").mockImplementation((id) => `F ${String(id)}`);
    w.set({ "sensor.v": "13" });
    const rows = w.all(".pnset .c3list > .cr");
    expect(rows.map((r) => r.tagName)).toEqual([
      "DIV",
      "DIV",
      "BUTTON",
      "BUTTON",
      "BUTTON",
      "BUTTON",
      "BUTTON",
      "BUTTON",
    ]);
    expect(rows.map((r) => r.className)).toEqual([
      "cr tap",
      "cr tap",
      "cr c7sw on",
      "cr tap hold",
      "cr tap",
      "cr tap",
      "cr tap",
      "cr tap",
    ]);
    expect(rows.map((r) => r.querySelector(".sn")?.textContent)).toEqual([
      "",
      "",
      "since now",
      "",
      "since now",
      "",
      "",
      "",
    ]);
    expect(rows[0]?.querySelector("b")?.textContent).toBe("5.0 min");
    expect(rows[2]?.querySelector("em")?.textContent).toBe("Child lock");
    expect(rows[2]?.getAttribute("aria-checked")).toBe("true");
    expect(rows[3]?.querySelector(".crv")?.textContent).toBe("Hold");
    expect(rows[4]?.querySelector(".crv")?.textContent).toBe("F select.m");
    expect(rows[5]?.querySelector(".crv")?.textContent).toMatch(/ago|\w/);
    const free = [...(rows[1]?.querySelectorAll<HTMLButtonElement>(".c7st") ?? [])];
    expect(free.map((b) => b.disabled)).toEqual([false, false]);
    w.set({
      "number.n": ["10", { min: 0, max: 10 }],
      "button.b": "unavailable",
      "switch.s": "unavailable",
    });
    const n = [...(rows[0]?.querySelectorAll<HTMLButtonElement>(".c7st") ?? [])];
    expect(n.map((b) => b.disabled)).toEqual([false, true]);
    expect(rows[3]?.querySelector(".crv")?.textContent).toBe("Unavailable");
    expect(rows[3]?.classList.contains("na")).toBe(true);
    expect(rows[2]?.classList.contains("na")).toBe(true);
  });

  it("steps a number, toggles a switch, opens the rest; a command runs only on a hold", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const p = win([{ type: "settings", entities: ids }], states);
    await vi.runAllTimersAsync();
    const w = await p;
    const more = vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);
    const rows = w.all(".pnset .c3list > .cr");
    rows[0]?.querySelector<HTMLElement>('[data-d="1"]')?.click();
    rows[0]?.querySelector<HTMLElement>("b")?.click();
    rows[1]?.querySelector<HTMLElement>('[data-d="-1"]')?.click();
    rows[2]?.click();
    press(need(rows[3]));
    hold(need(rows[3]));
    rows[4]?.click();
    expect(w.calls).toEqual([
      svc("number", "set_value", { entity_id: "number.n", value: 5.5 }),
      svc("number", "set_value", { entity_id: "number.free", value: 4 }),
      svc("homeassistant", "turn_off", { entity_id: "switch.s" }),
      svc("button", "press", { entity_id: "button.b" }),
    ]);
    expect(more.mock.calls).toEqual([["button.b"], ["select.m"]]);
    w.set({ "switch.s": "off" });
    rows[2]?.click();
    expect(w.calls.at(-1)).toEqual(svc("homeassistant", "turn_on", { entity_id: "switch.s" }));
    w.set({ "switch.s": "unavailable", "button.b": "unavailable", "number.n": "unknown" });
    vi.advanceTimersByTime(100);
    rows[2]?.click();
    hold(need(rows[3]));
    rows[0]?.querySelector<HTMLElement>('[data-d="1"]')?.click();
    w.set({ "number.n": null });
    rows[0]?.querySelector<HTMLElement>('[data-d="1"]')?.click();
    expect(w.calls.length).toBe(5);
    expect(rows[0]?.querySelector("b")?.textContent).toBe("–");
  });
});

describe("the device block", () => {
  it("opens the device's own values, read only when asked", async () => {
    const w = await win(
      [
        { type: "device", entity: "sensor.a", read_only: true },
        { type: "device", entity: "sensor.b", label: "Everything" },
        { type: "device" },
      ],
      { "sensor.a": "1", "sensor.b": "2" },
    );
    const dev = vi.spyOn(w.card.device, "open").mockImplementation(() => undefined);
    const drill = vi.spyOn(w.card.windows, "drill");
    const bs = w.all(".wb .c3list .cr");
    expect(bs.map((b) => b.querySelector(".crl")?.textContent)).toEqual([
      "All values",
      "Everything",
    ]);
    expect(w.all(".wb").length).toBe(3);
    bs[0]?.click();
    bs[1]?.click();
    expect(dev.mock.calls).toEqual([
      ["sensor.a", { readOnly: true }],
      ["sensor.b", { readOnly: false }],
    ]);
    expect(drill).toHaveBeenCalledTimes(2);
  });
});
