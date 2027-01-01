import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import type { HassMessage } from "../../src/core/hass.ts";
import { settle } from "../fixtures/card.ts";

const NOW = Date.parse("2026-06-01T12:00:00Z");
const HOUR = 3600e3;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** A row of Home Assistant's history, minimal: its state and when, in seconds. */
const row = (s: string, hoursAgo: number): { s: string; lu: number } => ({
  s,
  lu: (NOW - hoursAgo * HOUR) / 1000,
});

/** A connection whose history answers are given by the test, one by one. */
function answers(): {
  readonly sent: HassMessage[];
  readonly reply: (n: number, r: unknown) => void;
  readonly fail: (n: number, e: unknown) => void;
  readonly connection: {
    sendMessagePromise: (m: HassMessage) => Promise<unknown>;
    subscribeMessage: () => Promise<() => void>;
  };
} {
  const sent: HassMessage[] = [];
  const pending: { ok: (v: unknown) => void; no: (e: unknown) => void }[] = [];
  return {
    sent,
    reply: (n, r) => {
      pending[n]?.ok(r);
    },
    fail: (n, e) => {
      pending[n]?.no(e);
    },
    connection: {
      sendMessagePromise: (m) => {
        sent.push(m);
        return new Promise((ok, no) => {
          pending.push({ ok, no });
        });
      },
      subscribeMessage: () => Promise.resolve(() => undefined),
    },
  };
}

/** A window of one history block, its history answered by the test. */
async function chart(
  block: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<Opened & ReturnType<typeof answers>> {
  const a = answers();
  const w = await open({ w: { blocks: [{ type: "history", ...block }] } }, states, {
    more: { connection: a.connection },
  });
  return Object.assign(w, a);
}

describe("the history block", () => {
  it("is not drawn without an entity", async () => {
    const w = await chart({ entities: [{ label: "x" }, 3] });
    expect(w.all(".hist").length).toBe(0);
    expect(w.sent).toEqual([]);
  });

  it("asks Home Assistant for a day of every entity it shows, the shaded one too", async () => {
    const w = await chart(
      {
        entities: ["sensor.t", { entity: "sensor.t" }, "sensor.h"],
        shade: "climate.room",
      },
      { "sensor.t": ["21", { unit_of_measurement: "°C", friendly_name: "Air" }] },
    );
    expect(w.sent).toEqual([
      {
        type: "history/history_during_period",
        start_time: new Date(NOW - 24 * HOUR).toISOString(),
        entity_ids: ["sensor.t", "sensor.h", "climate.room"],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      },
    ]);
    expect(w.q(".hh b").textContent).toBe("Last 24 hours");
    expect(w.q(".charts").textContent).toBe("Loading…");
    expect(w.all(".hk span").map((s) => s.textContent)).toEqual([
      "Air",
      "Air",
      "sensor.h",
      "Heating",
    ]);
    expect(w.q(".hk i").getAttribute("style")).toBe("background:#eef2f6");
  });

  it("draws a chart for each unit, a value without one with the first, the shaded times behind", async () => {
    const w = await chart(
      {
        title: "Room",
        entities: [
          { entity: "sensor.t", color: "#123456" },
          { entity: "sensor.room_target", step: true, dash: true },
          "sensor.h",
          "sensor.n",
          { entity: "sensor.word" },
          { entity: "sensor.level", unit: "%", step: true, dash: true },
          "sensor.empty",
          "sensor.t_off",
        ],
        shade: { entity: "climate.room", color: "#ff000055", label: "Warming" },
      },
      {
        "sensor.t": ["21", { unit_of_measurement: "°C" }],
        "sensor.room_target": ["22", { unit_of_measurement: "°C" }],
        "sensor.h": ["50", { unit_of_measurement: "%" }],
        "sensor.word": ["off", { unit_of_measurement: "kWh" }],
        "sensor.empty": ["x", { unit_of_measurement: "lx" }],
        "sensor.t_off": ["off", { unit_of_measurement: "°C" }],
      },
    );
    w.reply(0, {
      "sensor.t": [row("19", 20), row("23", 10), row("22", 10), row("bad", 5)],
      "sensor.room_target": [
        { state: "22", last_changed: new Date(NOW - 12 * HOUR).toISOString() },
      ],
      "sensor.h": [{ s: "40", lc: (NOW - 6 * HOUR) / 1000 }, "not a row"],
      "sensor.n": [row("-1", 3), row("2", 2)],
      "sensor.word": [row("on", 1)],
      "sensor.level": [row("10", 4), row("30", 2)],
      "climate.room": [row("heating", 30), row("idle", 18), row("heating", 2)],
    });
    await settle();
    expect(w.q(".hh b").textContent).toBe("Room");
    const svgs = w.all(".charts svg");
    expect(svgs.map((s) => s.dataset.u)).toEqual(["°C", "%"]);
    expect(svgs.map((s) => s.getAttribute("viewBox"))).toEqual(["0 0 520 92", "0 0 520 68"]);
    expect(svgs[0]?.querySelectorAll(".ln").length).toBe(3);
    expect(svgs[0]?.querySelectorAll(".ln.dash").length).toBe(1);
    expect(svgs[0]?.querySelector(".ln")?.getAttribute("style")).toBe("stroke:#123456");
    expect(svgs[1]?.querySelectorAll(".ln").length).toBe(2);
    expect(svgs[1]?.querySelectorAll(".ln.dash").length).toBe(1);
    expect(svgs[1]?.querySelector(".ln.dash")?.getAttribute("d")).toMatch(
      /^M[\d.]+,[\d.]+H[\d.]+V/,
    );
    const sh = svgs[0]?.querySelectorAll(".sh");
    expect(sh?.length).toBe(2);
    expect(sh?.[0]?.getAttribute("style")).toBe("fill:#ff000055");
    expect(svgs[1]?.querySelectorAll(".xl").length).toBeGreaterThan(0);
    expect(svgs[0]?.querySelectorAll(".xl").length).toBe(0);
    // every axis says its unit, and the charts begin at the same place
    const axis = (i: number): (string | null)[] =>
      [...(svgs[i]?.querySelectorAll(".yl") ?? [])].map((t) => t.textContent);
    expect(axis(0)).toContain("0 °C");
    expect(axis(1).length).toBeGreaterThan(1);
    expect(axis(1).every((l) => l?.endsWith(" %"))).toBe(true);
    const from = w
      .all(".charts .yg")
      .map((p) => /^M([\d.]+)/.exec(String(p.getAttribute("d")))?.[1]);
    expect(new Set(from).size).toBe(1);
    expect(w.q(".hh small").textContent).toBe("19.0 – 23.0 °C");
    expect(w.all(".hk span").at(-1)?.textContent).toBe("Warming");
  });

  it("draws a line in steps only when the YAML says step, whatever its entity is called", async () => {
    const w = await chart(
      {
        entities: [
          "sensor.room_target",
          "sensor.room_setpoint",
          { entity: "sensor.t", step: true },
        ],
      },
      {
        "sensor.room_target": ["22", { unit_of_measurement: "°C" }],
        "sensor.room_setpoint": ["21", { unit_of_measurement: "°C" }],
        "sensor.t": ["20", { unit_of_measurement: "°C" }],
      },
    );
    w.reply(0, {
      "sensor.room_target": [row("22", 4), row("21", 2)],
      "sensor.room_setpoint": [row("21", 4), row("20", 2)],
      "sensor.t": [row("20", 4), row("19", 2)],
    });
    await settle();
    const lines = [...w.all(".charts svg .ln")];
    expect(lines.length).toBe(3);
    expect(lines.map((l) => (l.getAttribute("d") ?? "").includes("V"))).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("draws a line dashed only when the YAML says dash, apart from whether it steps", async () => {
    const w = await chart(
      {
        entities: [
          { entity: "sensor.a", step: true },
          { entity: "sensor.b", dash: true },
          { entity: "sensor.c", step: true, dash: true },
        ],
      },
      {
        "sensor.a": ["1", { unit_of_measurement: "°C" }],
        "sensor.b": ["2", { unit_of_measurement: "°C" }],
        "sensor.c": ["3", { unit_of_measurement: "°C" }],
      },
    );
    w.reply(0, {
      "sensor.a": [row("1", 4), row("2", 2)],
      "sensor.b": [row("2", 4), row("3", 2)],
      "sensor.c": [row("3", 4), row("4", 2)],
    });
    await settle();
    const lines = [...w.all(".charts svg .ln")];
    expect(lines.map((l) => l.classList.contains("dash"))).toEqual([false, true, true]);
    expect(lines.map((l) => (l.getAttribute("d") ?? "").includes("V"))).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("puts the times under the last chart drawn, also when a unit after it has no numbers", async () => {
    const w = await chart(
      { entities: ["sensor.w", "sensor.t", "sensor.h"] },
      {
        "sensor.w": ["off", { unit_of_measurement: "W" }],
        "sensor.t": ["21", { unit_of_measurement: "°C" }],
        "sensor.h": ["on", { unit_of_measurement: "%" }],
      },
    );
    w.reply(0, {});
    await settle();
    const svgs = w.all(".charts svg");
    expect(svgs.map((s) => s.getAttribute("viewBox"))).toEqual(["0 0 520 108"]);
    expect(svgs[0]?.querySelectorAll(".xl").length).toBeGreaterThan(0);
  });

  it("writes each line of an axis as it is, also at steps of two and a half", async () => {
    const w = await chart(
      { entities: ["sensor.p"] },
      { "sensor.p": ["7", { unit_of_measurement: "W" }] },
    );
    w.reply(0, { "sensor.p": [row("0", 3), row("6", 2)] });
    await settle();
    expect(w.all(".charts .yl").map((t) => t.textContent)).toEqual(["0.0 W", "2.5 W", "5.0 W"]);
  });

  it("makes room for a long unit by the axis", async () => {
    const w = await chart(
      { entities: ["sensor.p"] },
      { "sensor.p": ["2000", { unit_of_measurement: "kWh/day" }] },
    );
    w.reply(0, { "sensor.p": [row("0", 3), row("2000", 2)] });
    await settle();
    expect(w.all(".charts .yl").map((t) => t.textContent)).toContain("1,000 kWh/day");
    expect(Number(w.q(".charts .yl").getAttribute("x"))).toBeGreaterThan(70);
  });

  it("labels the line through zero 0, never -0", async () => {
    const w = await chart({ entities: ["sensor.d"] }, { "sensor.d": "2" });
    w.reply(0, { "sensor.d": [row("0", 3), row("2", 2)] });
    await settle();
    const ys = w.all(".charts .yl").map((t) => t.textContent);
    expect(ys[0]).toBe("0");
    expect(ys).not.toContain("-0");
  });

  it("draws nothing again until something changes", async () => {
    const w = await chart({ entities: ["sensor.t"] }, { "sensor.t": "21" });
    w.reply(0, { "sensor.t": [row("20", 3)] });
    await settle();
    const svg = w.q(".charts svg");
    w.set({ "sensor.t": "21" });
    expect(w.q(".charts svg")).toBe(svg);
    vi.setSystemTime(NOW + 10 * 60e3);
    w.set({ "sensor.t": "21" });
    expect(w.q(".charts svg")).not.toBe(svg);
  });

  it("draws a long history as its mean, its range as a band", async () => {
    const many = Array.from({ length: 300 }, (_, i) => row(String(i % 7), 23.9 - i * 0.075));
    const w = await chart({ entities: ["sensor.p"] }, { "sensor.p": "1" });
    w.reply(0, { "sensor.p": many });
    await settle();
    expect(w.all(".charts .band").length).toBe(1);
    expect(w.q(".charts .band").getAttribute("d")).toMatch(/Z$/);
  });

  it("says there is no history when there is no number to draw", async () => {
    const w = await chart({ entities: ["sensor.word", "sensor.gone"] }, { "sensor.word": "off" });
    w.reply(0, { "sensor.word": [row("on", 3)] });
    await settle();
    expect(w.q(".charts").textContent).toBe("No history yet");
    expect(w.q(".hh small").textContent).toBe("");
  });

  it("draws the states it has when Home Assistant's history fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = await chart({ entities: ["sensor.t"], hours: 1 }, { "sensor.t": "21" });
    expect(w.q(".hh b").textContent).toBe("Last hour");
    w.fail(0, new Error("down"));
    await settle();
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: history: the history could not be read",
      expect.any(Error),
    );
    expect(w.all(".charts svg").length).toBe(1);
  });

  it("waits for a history it cannot ask for", async () => {
    const w = await open(
      { w: { blocks: [{ type: "history", entities: ["sensor.t"] }] } },
      { "sensor.t": "21" },
    );
    w.set({ "sensor.t": "22" });
    expect(w.q(".charts").textContent).toBe("Loading…");
  });

  it("offers a choice of periods, and asks again for the one chosen", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = await chart(
      { entities: ["sensor.t"], periods: [24, 168, 720, -1] },
      { "sensor.t": "21" },
    );
    const bs = w.all(".hper button");
    expect(bs.map((b) => b.textContent)).toEqual(["24 h", "7 d", "30 d"]);
    expect(bs.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    bs[0]?.click();
    expect(w.sent.length).toBe(1);
    bs[1]?.click();
    expect(w.q(".hh b").textContent).toBe("Last 7 days");
    expect(w.sent[1]?.start_time).toBe(new Date(NOW - 168 * HOUR).toISOString());
    bs[2]?.click();
    // answers to a period no longer shown are dropped
    w.reply(0, { "sensor.t": [row("5", 3)] });
    w.fail(1, new Error("late"));
    await settle();
    expect(w.q(".charts").textContent).toBe("Loading…");
    expect(warn).not.toHaveBeenCalled();
    w.reply(2, { "sensor.t": [row("20", 400), row("22", 100)] });
    await settle();
    expect(w.all(".charts .xl").length).toBeGreaterThan(0);
    bs[1]?.click();
    w.reply(3, { "sensor.t": [row("20", 100)] });
    await settle();
    expect(w.all(".charts .xl").length).toBeGreaterThan(0);
  });

  it("lists the times the shaded state held, newest first", async () => {
    const w = await chart(
      {
        entities: ["sensor.p"],
        hours: 48,
        shade: { entity: "binary_sensor.off", list: true, label: "Off" },
      },
      { "sensor.p": "1", "binary_sensor.off": "off" },
    );
    w.reply(0, {
      "sensor.p": [row("1", 40)],
      "binary_sensor.off": [row("on", 40), row("off", 39.5), row("on", 0.5)],
    });
    await settle();
    expect(w.q(".hlist b").textContent).toBe("Off 2 times in the last 2 days");
    const rows = w.all(".hlist div");
    expect(rows.length).toBe(2);
    expect(rows[0]?.querySelector("span")?.textContent).toMatch(/ – now$/);
    expect(rows[0]?.querySelectorAll("span")[1]?.textContent).toBe("30 min");
    expect(rows[1]?.querySelector("span")?.textContent).not.toMatch(/now/);
  });

  it("says once, and how many more than eight, and when it never held", async () => {
    const one = await chart(
      { entities: ["sensor.p"], shade: { entity: "climate.c", is: ["heat"], list: true } },
      { "sensor.p": "1", "climate.c": "off" },
    );
    one.reply(0, { "climate.c": [row("heat", 3), row("off", 2)] });
    await settle();
    expect(one.q(".hlist b").textContent).toBe("Heating once in the last 24 hours");
    const ten = Array.from({ length: 20 }, (_, i) => row(i % 2 ? "off" : "heating", 20 - i));
    const many = await chart(
      { entities: ["sensor.p"], shade: { entity: "climate.c", list: true } },
      { "sensor.p": "1", "climate.c": "off" },
    );
    many.reply(0, { "climate.c": ten });
    await settle();
    expect(many.q(".hlist b").textContent).toBe("Heating 10 times in the last 24 hours");
    expect(many.q(".hlist .more").textContent).toBe("and 2 more");
    const none = await chart(
      { entities: ["sensor.p"], shade: { entity: "climate.c", list: true } },
      { "sensor.p": "1", "climate.c": "off" },
    );
    none.reply(0, {});
    await settle();
    expect(none.q(".hlist b").textContent).toBe("Not heating in the last 24 hours");
    expect(none.q(".hlist").classList.contains("none")).toBe(true);
  });

  it("reads the moment under a finger or the mouse", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const p = chart({ entities: ["sensor.t", "sensor.gone"] }, { "sensor.t": "21" });
    await vi.runAllTimersAsync();
    const w = await p;
    const hw = w.q(".hw");
    const tip = w.q(".tip");
    const cur = w.q(".cur");
    const ev = (type: string, x: number, pointerType = "touch", buttons = 0): void => {
      hw.dispatchEvent(new PointerEvent(type, { clientX: x, pointerType, buttons }));
    };
    ev("pointerdown", 100);
    expect(tip.hidden).toBe(true);
    w.reply(0, { "sensor.t": [row("20", 3)] });
    await vi.runAllTimersAsync();
    vi.spyOn(w.q(".charts"), "getBoundingClientRect").mockReturnValue(new DOMRect(10, 0, 520, 100));
    ev("pointerdown", 285);
    expect(tip.hidden).toBe(false);
    expect(cur.hidden).toBe(false);
    expect(cur.style.left).toBe("275px");
    expect(tip.textContent).toMatch(/\d/);
    // no value before the line's first
    expect(tip.querySelector("div")).toBeNull();
    ev("pointermove", 0);
    expect(cur.style.left).toBe("275px");
    ev("pointermove", 0, "touch", 1);
    expect(cur.style.left).toBe("30px");
    ev("pointerup", 0);
    expect(tip.hidden).toBe(false);
    ev("pointerdown", 1000);
    expect(cur.style.left).toBe("520px");
    expect(tip.querySelector("div")?.textContent).toMatch(/^2[01](\.0)? /);
    vi.advanceTimersByTime(2000);
    expect(tip.hidden).toBe(false);
    ev("pointerup", 0);
    vi.advanceTimersByTime(2000);
    expect(tip.hidden).toBe(true);
    ev("pointermove", 200, "mouse");
    expect(tip.hidden).toBe(false);
    ev("pointerleave", 0, "touch");
    expect(tip.hidden).toBe(false);
    ev("pointerleave", 0, "mouse");
    expect(tip.hidden).toBe(true);
    ev("pointermove", 200, "mouse");
    ev("pointerup", 200, "mouse");
    expect(tip.hidden).toBe(true);
  });

  it("reads a day as well as a time over more than a day", async () => {
    const w = await chart({ entities: ["sensor.t"], hours: 48 }, { "sensor.t": "21" });
    w.reply(0, { "sensor.t": [row("20", 30)] });
    await settle();
    vi.spyOn(w.q(".charts"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 520, 100));
    w.q(".hw").dispatchEvent(new PointerEvent("pointerdown", { clientX: 200 }));
    const short = w.q(".tip").textContent;
    expect(short).toMatch(/\d/);
  });
});
