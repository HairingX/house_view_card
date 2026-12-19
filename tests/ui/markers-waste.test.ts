import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { find, findAll, key, tabOf } from "../fixtures/markers.ts";
import * as press from "../../src/ui/press.ts";

const BINS = {
  type: "waste",
  at: [0.5, 0.5],
  bins: [
    { entity: "sensor.bin_paper", out: "input_boolean.paper_out" },
    { entity: "sensor.bin_rest", out: "input_datetime.rest_out", icon: "mdi:trash-can" },
    { entity: "sensor.bin_glass", out: "input_boolean.glass_out" },
    "sensor.bin_plastic",
  ],
};

const STATES: Record<string, StateSpec> = {
  "sensor.bin_paper": ["1", { friendly_name: "Bin paper" }],
  "sensor.bin_rest": ["1", { friendly_name: "Bin rest", entity_picture: "/local/rest.png" }],
  "sensor.bin_glass": ["0", { friendly_name: "Bin glass" }],
  "sensor.bin_plastic": ["5", { friendly_name: "Bin plastic" }],
  "input_boolean.paper_out": "off",
  "input_boolean.glass_out": "off",
  "input_datetime.rest_out": "2026-01-02",
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 0, 1, 12, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the bins' chip", () => {
  it("shows the bins of the next collection, when it is, and how urgent", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    m.card.waste.render();
    const el = find(m.card, ".waste");
    expect(el.classList.contains("soon")).toBe(true);
    expect(el.querySelector(".days")?.textContent).toBe("tomorrow");
    expect(el.title).toBe("paper, rest");
    const bins = [...el.querySelectorAll(".icons .bin")];
    expect(bins.map((b) => b.className)).toEqual(["bin", "bin out"]);
    expect(bins[0]?.textContent).toBe("🗑");
    expect(bins[1]?.querySelector("img")?.getAttribute("src")).toBe("/local/rest.png");
  });

  it("is drawn again only when what it shows changes", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    m.card.waste.render();
    const el = find(m.card, ".waste");
    const icons = el.querySelector(".icons");
    m.card.waste.render();
    expect(el.querySelector(".icons")).toBe(icons);
    m.set({ "input_boolean.paper_out": "on" });
    m.card.waste.render();
    expect(el.classList.contains("done")).toBe(true);
    expect(el.classList.contains("soon")).toBe(false);
    expect(el.querySelector(".icons")).not.toBe(icons);
  });

  it("says no day while no collection is known", async () => {
    const m = await mount(tabOf([{ ...BINS, bins: ["sensor.bin_none"] }]));
    m.card.waste.render();
    const el = find(m.card, ".waste");
    expect(el.querySelector(".days")?.textContent).toBe("–");
    expect(el.classList.contains("later")).toBe(true);
  });

  it("opens the bins' window on a click and on Enter", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const sheet = vi.spyOn(m.card.waste, "open");
    const el = find(m.card, ".waste");
    el.click();
    key(el, "Enter");
    key(el, "x");
    expect(sheet).toHaveBeenCalledTimes(2);
  });
});

describe("the bins' window", () => {
  it("lists every bin, soonest first and those collected today last", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const it0 = m.card.waste.chips[0]?.it;
    if (!it0) throw new Error("no bins");
    m.card.waste.open(it0);
    expect(find(m.card, ".sheet h3").textContent).toContain("Bins");
    const rows = findAll(m.card, ".bins .row2");
    expect(rows.map((r) => r.querySelector(".nm span")?.textContent)).toEqual([
      "paper",
      "rest",
      "plastic",
      "glass",
    ]);
    expect(rows.map((r) => r.querySelector(".nm small")?.textContent)).toEqual([
      "tomorrow",
      "tomorrow",
      "in 5 days",
      "today",
    ]);
    expect(rows.map((r) => r.classList.contains("next"))).toEqual([true, true, false, false]);
    expect(rows.map((r) => r.querySelector(".tg")?.textContent ?? null)).toEqual([
      "Mark as out",
      "Out ✓",
      null,
      null,
    ]);
  });

  it("marks a bin out, and in again", async () => {
    const m = await mount(tabOf([{ ...BINS, name: "Recycling" }]), STATES);
    const it0 = m.card.waste.chips[0]?.it;
    if (!it0) throw new Error("no bins");
    m.card.waste.open(it0);
    expect(find(m.card, ".sheet h3").textContent).toContain("Recycling");
    const ok = vi.spyOn(press, "answer");
    for (const b of findAll(m.card, ".bins .tg")) b.click();
    expect(m.hass.calls).toEqual([
      {
        domain: "input_boolean",
        service: "turn_on",
        data: { entity_id: "input_boolean.paper_out" },
      },
      {
        domain: "input_datetime",
        service: "set_datetime",
        data: { entity_id: "input_datetime.rest_out", date: "2000-01-01" },
      },
    ]);
    expect(ok).toHaveBeenCalledTimes(2);
  });

  it("is drawn again only when a bin changes", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const it0 = m.card.waste.chips[0]?.it;
    if (!it0) throw new Error("no bins");
    m.card.waste.open(it0);
    const first = find(m.card, ".bins .row2");
    m.card.windows.redraw();
    expect(find(m.card, ".bins .row2")).toBe(first);
    m.set({ "input_boolean.paper_out": "on" });
    m.card.windows.redraw();
    expect(find(m.card, ".bins .row2")).not.toBe(first);
    expect(find(m.card, ".bins .row2 .tg").textContent).toBe("Out ✓");
  });
});

it("has no bins without Home Assistant", async () => {
  const m = await mount(tabOf([BINS]), STATES);
  const it0 = m.card.waste.chips[0]?.it;
  if (!it0) throw new Error("no bins");
  m.card._hass = undefined;
  expect(m.card.waste.state(it0).bins).toEqual([]);
});
