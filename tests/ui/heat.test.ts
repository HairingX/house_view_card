import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HassConnection, HassMessage } from "../../src/core/hass.ts";
import { HOUR, heatRange } from "../../src/model/heat.ts";
import { HouseViewCard } from "../../src/ui/card.ts";
import { HeatHistory } from "../../src/ui/heat.ts";
import { mount } from "../fixtures/card.ts";
import { fakeHass, type StateSpec } from "../fixtures/hass.ts";

const NOW = new Date(2026, 0, 15, 12, 0);

const TAB = {
  id: "climate",
  name: "Climate",
  items: [
    {
      type: "climate",
      climate: ["climate.a"],
      floor: ["sensor.fa"],
      at: [0.25, 0.25],
      heating: {
        time: "sensor.ta",
        limited_time: "sensor.la",
        air: "sensor.aa",
        target: "sensor.tga",
      },
    },
    {
      type: "climate",
      climate: ["climate.b", "climate.c"],
      at: [0.75, 0.75],
      rooms: ["r2", "nowhere"],
      heating: [
        { limited: "binary_sensor.lim" },
        { state: { entity: "climate.c", attribute: "hvac_action", is: "heating" } },
      ],
    },
    {
      type: "climate",
      climate: ["climate.d"],
      floor: ["sensor.fd"],
      at: [0.9, 0.1],
      name: "Shed",
      heating: { air: "sensor.ad" },
    },
  ],
};

const ROOMS = [
  {
    id: "r1",
    outline: [
      [0, 0],
      [0.5, 0],
      [0.5, 0.5],
      [0, 0.5],
    ],
  },
  {
    id: "r2",
    outline: [
      [0.5, 0.5],
      [1, 0.5],
      [1, 1],
      [0.5, 1],
    ],
  },
];

const STATES: Record<string, StateSpec> = {
  "climate.a": ["heat", { friendly_name: "Kitchen" }],
  "climate.b": ["heat", { friendly_name: "Living" }],
  "climate.c": ["heat", {}],
  "climate.d": ["heat", { friendly_name: "Shed thermostat" }],
  "sensor.out": "4",
};

const sec = (t: number) => t / 1000;

/** What Home Assistant answers: statistics, and the history with and without attributes. */
function answers(r = heatRange("week", 0, NOW.getTime())): (m: HassMessage) => unknown {
  const t0 = r.start;
  const later = new Date(2026, 0, 12, 0, 0).getTime();
  return (m) => {
    if (m.type === "recorder/statistics_during_period")
      return {
        "sensor.ta": [
          { start: t0, change: 0.5 },
          { start: t0 + HOUR, change: -1 },
        ],
        "sensor.la": [{ start: t0, change: 0.25 }],
        "sensor.aa": [
          { start: t0, mean: 21 },
          { start: t0 + HOUR, mean: 21.25 },
          { start: t0 + 2 * HOUR, mean: 21.5 },
        ],
        "sensor.ad": [{ start: t0, mean: 12 }],
        "sensor.fd": [{ start: t0, mean: 10 }],
        "sensor.tga": [{ start: t0, mean: 22 }],
        "sensor.fa": [{ start: t0, mean: 26.4, max: 27 }],
        "sensor.out": [{ start: t0, mean: 5 }],
      };
    if (m.no_attributes)
      return {
        "binary_sensor.lim": [
          { s: "on", lu: sec(later) },
          { s: "off", lu: sec(later + HOUR / 2) },
        ],
      };
    return {
      "climate.b": [
        { s: "heat", a: { hvac_action: "heating" }, lu: sec(later) },
        { s: "heat", a: { hvac_action: "idle" }, lu: sec(later + 2 * HOUR) },
      ],
      "climate.c": [
        { s: "heat", a: { hvac_action: "heating" }, lu: sec(later + HOUR) },
        { s: "heat", a: { hvac_action: "idle" }, lu: sec(later + 2 * HOUR) },
      ],
    };
  };
}

function connection(answer: (m: HassMessage) => unknown): HassConnection & {
  sent: HassMessage[];
} {
  const sent: HassMessage[] = [];
  return {
    sent,
    sendMessagePromise: (m) => {
      sent.push(m);
      try {
        return Promise.resolve(answer(m));
      } catch (e) {
        return Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
    },
    subscribeMessage: () => Promise.resolve(() => undefined),
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
}

async function openHeat(
  answer: (m: HassMessage) => unknown = answers(),
  tab: unknown = TAB,
  ctl: Record<string, unknown> = { type: "history", outdoor: "sensor.out" },
  lang: string | undefined = "en",
) {
  const m = await mount({ tabs: [tab], rooms: ROOMS }, STATES);
  const conn = connection(answer);
  m.card._hass = fakeHass(STATES, {
    connection: conn,
    ...(lang ? { locale: { language: lang } } : {}),
  });
  const heat = new HeatHistory(m.card);
  heat.open(ctl);
  await settle();
  return { ...m, heat, conn };
}

const root = (card: HouseViewCard): ShadowRoot => {
  const r = card.shadowRoot;
  if (!r) throw new Error("no shadow root");
  return r;
};
const panel = (card: HouseViewCard) => root(card).querySelector<HTMLElement>(".hpanel");
const rows = (card: HouseViewCard) =>
  [...root(card).querySelectorAll(".hpanel .hrow")].map(
    (r) =>
      `${r.querySelector(".hn")?.textContent ?? ""} = ${r.querySelector(".hv")?.textContent ?? ""}`,
  );
const click = (el: Element | null | undefined) => {
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) throw new Error("nothing to click");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
};
const button = (card: HouseViewCard, a: string, v?: string) =>
  root(card).querySelector(`.hpanel [data-a=${a}]${v ? `[data-v="${v}"]` : ""}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the heating history", () => {
  it("lists each room by its heating, the most first, with what else is known of it", async () => {
    const { card, heat } = await openHeat();
    expect(heat.isOpen).toBe(true);
    expect(panel(card)?.getAttribute("aria-label")).toBe("Heating history");
    expect(rows(card)).toEqual([
      "Living = 2.0 h",
      "climate.c = 1.0 h",
      "Kitchen = 0.5 h",
      "Shed = –",
    ]);
    const small = [...root(card).querySelectorAll(".hrow small")].map((s) => s.textContent);
    expect(small.some((s) => s.includes("floor-limited"))).toBe(true);
    expect(small.some((s) => s.includes("air 21.3° / 22.0°"))).toBe(true);
    expect(small.some((s) => s.includes("floor 26.4° (max 27.0°)"))).toBe(true);
    expect(root(card).querySelector(".hpanel .hs:not(.hm)")?.textContent).toContain(
      "Outdoor 5.0°C average",
    );
    expect(root(card).querySelector(".hh b")?.textContent).toBe("Heating");
    expect(card._card.classList.contains("heatmap")).toBe(true);
  });

  it("colours the rooms it heats on the map, and labels each thermostat's numbers", async () => {
    const { card } = await openHeat();
    const polys = [...root(card).querySelectorAll(".hmap polygon")];
    expect(polys.map((p) => p.getAttribute("data-units"))).toEqual([
      "climate.a",
      "climate.b,climate.c",
    ]);
    expect(polys.every((p) => Number(p.getAttribute("fill-opacity")) > 0)).toBe(true);
    const labs = [...root(card).querySelectorAll(".hlab")];
    expect(labs.map((l) => l.classList.contains("many"))).toEqual([false, true, false]);
    expect(labs[0]?.querySelector("small")?.textContent).toMatch(/^\d+ %$/);
    expect(labs[1]?.querySelector("small")?.textContent).toBe("Living");
    expect(labs[2]?.querySelector("button")?.getAttribute("aria-label")).toBe("Shed: –");
  });

  it("opens a room's course from its row, its label or its floor, and goes back to the list", async () => {
    const { card, heat } = await openHeat();
    click(button(card, "unit", "climate.a"));
    await settle();
    expect(heat.unit).toBe("climate.a");
    expect(root(card).querySelector(".hh b")?.textContent).toBe("Kitchen");
    expect(root(card).querySelector(".hbody")?.className).toBe("hbody hd");
    expect(root(card).querySelectorAll(".hch rect[fill='#f2b45c']").length).toBeGreaterThan(0);
    expect(root(card).querySelector(".hnums b")?.textContent).toBe("0.5 h");
    expect([...root(card).querySelectorAll(".hch text")].map((t) => t.textContent)).toEqual(
      expect.arrayContaining(["20°", "23.5°", "27°"]),
    );
    expect(root(card).querySelector(".hlab button.cur")?.getAttribute("data-unit")).toBe(
      "climate.a",
    );
    expect(root(card).querySelector(".hmap polygon.cur")?.getAttribute("data-units")).toBe(
      "climate.a",
    );
    click(button(card, "back"));
    await settle();
    expect(heat.unit).toBeNull();
    // A floor two thermostats heat: tapped again, the next.
    const two = root(card).querySelector(".hmap polygon[data-units='climate.b,climate.c']");
    click(two);
    await settle();
    expect(heat.unit).toBe("climate.b");
    click(root(card).querySelector(".hmap polygon[data-units='climate.b,climate.c']"));
    await settle();
    expect(heat.unit).toBe("climate.c");
    click(root(card).querySelector(".hlab button[data-unit='climate.d']"));
    await settle();
    expect(heat.unit).toBe("climate.d");
  });

  it("shows a room's course over each period, ticked in its own way", async () => {
    const { card, heat } = await openHeat();
    click(button(card, "unit", "climate.b"));
    await settle();
    expect(root(card).querySelector(".hch rect[fill='#9aa6b5']")).not.toBeNull();
    for (const [per, unit] of [
      ["day", "hour"],
      ["month", "day"],
      ["year", "month"],
    ] as const) {
      click(button(card, "per", per));
      await settle();
      expect(heat.per).toBe(per);
      expect(root(card).querySelector(".hlg")?.textContent).toContain(`Heating, of each ${unit}`);
      expect(root(card).querySelectorAll(".hch text").length).toBeGreaterThan(3);
    }
  });

  it("goes back and forth a period, never into the future", async () => {
    const { card, heat } = await openHeat();
    const later = () => button(card, "next");
    expect(later()?.hasAttribute("disabled")).toBe(true);
    click(button(card, "prev"));
    await settle();
    expect(heat.off).toBe(1);
    expect(later()?.hasAttribute("disabled")).toBe(false);
    click(later());
    await settle();
    expect(heat.off).toBe(0);
    // A disabled button does nothing.
    click(later());
    await settle();
    expect(heat.off).toBe(0);
  });

  it("measures the rooms by floor-limited time and floor temperature too", async () => {
    const { card, heat } = await openHeat();
    click(button(card, "metric", "limited"));
    await settle();
    expect(heat.metric).toBe("limited");
    const limited = rows(card);
    expect(limited[0]).toBe("Living = 0.5 h");
    click(button(card, "metric", "floor"));
    await settle();
    expect(rows(card)[0]).toBe("Kitchen = 26.4 °C");
    expect(root(card).querySelector(".hrow small")?.textContent).toContain("floor max 27.0°");
    expect(root(card).querySelector(".hlab:not(.many) small")).toBeNull();
    expect(root(card).querySelector(".hpanel .hm")?.textContent).not.toBe("");
  });

  it("ignores a choice it does not know", async () => {
    const { heat } = await openHeat();
    const draw = vi.spyOn(heat, "draw");
    heat._act({ a: "per", v: "decade" });
    heat._act({ a: "metric", v: "colour" });
    heat._act({ a: "unit" });
    heat._act({ a: "nothing" });
    expect(heat.per).toBe("week");
    expect(heat.metric).toBe("heat");
    expect(heat.unit).toBeNull();
    expect(draw).toHaveBeenCalledTimes(4);
  });

  it("closes from its button, telling who opened it, and keeps the cache for five minutes", async () => {
    const { card, heat, conn } = await openHeat();
    const closed = vi.fn();
    heat.onclose = closed;
    const pad = vi.spyOn(card, "_padFor");
    click(button(card, "close"));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(pad).toHaveBeenCalledWith(null);
    expect(panel(card)).toBeNull();
    expect(root(card).querySelector(".hmap")).toBeNull();
    expect(heat.el).toBeNull();
    expect(heat.map).toBeNull();
    expect(heat.labs).toBeNull();
    expect(card._card.classList.contains("heatmap")).toBe(false);
    const asked = conn.sent.length;
    heat.open({ type: "history" });
    await settle();
    expect(conn.sent.length).toBe(asked);
    vi.setSystemTime(NOW.getTime() + 301000);
    heat.close(true);
    heat.open({ type: "history" });
    await settle();
    expect(conn.sent.length).toBeGreaterThan(asked);
    // Closed quietly, or closed when it was not open: no one is told.
    heat.close(true);
    heat.close();
    expect(closed).toHaveBeenCalledTimes(2);
    await heat.draw(true);
  });

  it("says when there is no heating data, and from when there is", async () => {
    const empty = await openHeat(() => ({}));
    expect(empty.card.shadowRoot?.querySelector(".hpanel .hs:not(.hm)")?.textContent).toBe(
      "No heating data in this period",
    );
    document.body.replaceChildren();
    const late = new Date(2026, 0, 13).getTime();
    const some = await openHeat(
      (m) =>
        m.type === "recorder/statistics_during_period"
          ? {}
          : {
              "climate.b": [{ s: "heat", a: { hvac_action: "heating" }, lu: sec(late) }],
            },
      TAB,
      { type: "history", outdoor: "sensor.nowhere" },
      undefined,
    );
    expect(some.card.shadowRoot?.querySelector(".hpanel .hs:not(.hm)")?.textContent).toMatch(
      /^Heating data from /,
    );
  });

  it("goes on without what Home Assistant could not answer, and says when it got nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await openHeat(() => {
      throw new Error("refused");
    });
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: heat: the statistics could not be read",
      expect.any(Error),
    );
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: heat: the history could not be read",
      expect.any(Error),
    );
    expect(rows(card)).toContain("Shed = –");
    document.body.replaceChildren();
    const m = await mount({ tabs: [TAB], rooms: ROOMS }, STATES);
    const heat = new HeatHistory(m.card);
    heat.open({ type: "history" });
    await settle();
    expect(m.card.shadowRoot?.querySelector(".hpanel .hmsg")?.textContent).toBe(
      "Couldn't get the history.",
    );
    // Closed while it fetched: nothing is drawn.
    heat.close(true);
    heat.cache.clear();
    const p = heat.draw(true);
    await p;
    expect(m.card.shadowRoot?.querySelector(".hpanel")).toBeNull();
  });

  it("drops a drawing that ends after a newer one, or after it closed", async () => {
    const { card, heat } = await openHeat();
    heat.cache.clear();
    const first = heat.draw(true);
    expect(card.shadowRoot?.querySelector(".hpanel .hmsg")?.textContent).toBe(
      "Getting the history…",
    );
    const second = heat.draw(false);
    await Promise.all([first, second]);
    expect(heat.res).toBeDefined();
    heat.cache.clear();
    const late = heat.draw(true);
    heat.close(true);
    await late;
    expect(panel(card)).toBeNull();
  });

  it("forgets a room no longer among the numbers", async () => {
    const { card, heat } = await openHeat();
    heat.unit = "climate.gone";
    await heat.draw(false);
    expect(heat.unit).toBeNull();
    expect(root(card).querySelector(".hbody")?.className).toBe("hbody hl");
  });

  it("measures by heating when no room has a source of floor-limited time", async () => {
    const tab = {
      id: "climate",
      items: [{ type: "climate", climate: ["climate.d"], at: [0.9, 0.1] }],
    };
    const { card, heat, conn } = await openHeat(answers(), tab, { type: "history" });
    expect(conn.sent.map((m) => m.type)).not.toContain("recorder/statistics_during_period");
    expect(button(card, "metric", "limited")).toBeNull();
    heat.metric = "limited";
    await heat.draw(false);
    expect(heat.metric).toBe("heat");
  });

  it("says so on a tab without climate entities", async () => {
    const { card } = await openHeat(answers(), { id: "climate", items: [] });
    expect(root(card).querySelector(".hpanel .hmsg")?.textContent).toBe(
      "No climate entities on this tab.",
    );
  });

  it("lies under the tab bar on a tablet, and takes the bottom of a phone", async () => {
    const m = await mount({ tabs: [TAB, { id: "other", items: [] }], rooms: ROOMS }, STATES);
    m.card._hass = fakeHass(STATES, { connection: connection(answers()) });
    const bar = root(m.card).querySelector<HTMLElement>(".modes");
    if (!bar) throw new Error("no tab bar");
    Object.defineProperty(bar, "offsetHeight", { value: 40 });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 10, 100, 40));
    vi.spyOn(m.card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 600));
    const heat = new HeatHistory(m.card);
    heat.open({ type: "history" });
    expect(heat.el?.className).toBe("hpanel pop");
    expect(heat.el?.style.getPropertyValue("--htop")).toBe("62px");
    // Opened again: the style once, the panel anew.
    heat.open({ type: "history" });
    expect(root(m.card).querySelectorAll("#heatstyle").length).toBe(1);
    expect(root(m.card).querySelectorAll(".hpanel").length).toBe(1);
    vi.spyOn(m.card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 600));
    m.card._compact = true;
    heat.open({ type: "history" });
    expect(heat.el?.className).toBe("hpanel hsheet");
    expect(heat.el?.style.height).toBe("348px");
    await settle();
  });

  it("puts its tab bar aside when it has none in sight", async () => {
    const m = await mount({ tabs: [TAB], rooms: ROOMS }, STATES);
    const heat = new HeatHistory(m.card);
    heat.open({ type: "history" });
    expect(heat.el?.style.getPropertyValue("--htop")).toBe("");
    await settle();
  });

  it("opens nothing on a card not drawn yet", () => {
    const card = new HouseViewCard();
    card._card = document.createElement("div");
    const heat = new HeatHistory(card);
    heat.open({ type: "history" });
    expect(heat.isOpen).toBe(false);
  });

  it("measures by heating before it has numbers, when floor-limited time is asked for", () => {
    const heat = new HeatHistory(new HouseViewCard());
    heat.metric = "limited";
    expect(heat._val({ hours: 2 } as Parameters<HeatHistory["_val"]>[0])).toBe(2);
    expect(heat.metric).toBe("heat");
  });

  it("does nothing for a tap on the panel that is no button", async () => {
    const { card, heat } = await openHeat();
    const act = vi.spyOn(heat, "_act");
    const p = panel(card);
    if (!p) throw new Error("no panel");
    p.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const text = document.createTextNode("x");
    p.appendChild(text);
    text.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(act).not.toHaveBeenCalled();
  });

  it("draws nothing when it closed before Home Assistant could be asked", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const m = await mount({ tabs: [TAB], rooms: ROOMS }, STATES);
    const heat = new HeatHistory(m.card);
    heat.open({ type: "history" });
    heat.close(true);
    await settle();
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: heat: the history could not be read",
      expect.any(TypeError),
    );
    expect(m.card.shadowRoot?.querySelector(".hpanel")).toBeNull();
  });

  it("names a lone thermostat by its item, else its entity's name, else its id", async () => {
    const { card, heat } = await openHeat();
    vi.spyOn(card, "_itemName").mockReturnValue("");
    card._rooms = undefined;
    expect(heat._units().map((u) => [u.name, u.rooms.length])).toEqual([
      ["Kitchen", 0],
      ["Living", 0],
      ["climate.c", 0],
      ["Shed thermostat", 0],
    ]);
    card._hass = fakeHass({ "climate.a": "heat" });
    expect(heat._units()[0]?.name).toBe("climate.a");
  });

  it("lists the rooms the cases look at", async () => {
    const { heat } = await openHeat();
    const units = heat._units();
    expect(units.map((u) => [u.id, u.name, u.rooms.map((r) => r.id)])).toEqual([
      ["climate.a", "Kitchen", ["r1"]],
      ["climate.b", "Living", ["r2"]],
      ["climate.c", "climate.c", ["r2"]],
      ["climate.d", "Shed", []],
    ]);
  });
});
