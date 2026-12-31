import { useLanguage } from "../../src/core/i18n.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import {
  controlActions,
  controlCorner,
  controlCovers,
  controlItems,
  controlName,
  controlProblem,
  controlShown,
  controlSteps,
  doName,
  isCompass,
  itemEntity,
  panelKind,
  ringArc,
  ringPoint,
  RING_R,
  sideArc,
  sideVector,
  slideAway,
  sunVector,
  targetText,
  type Box,
} from "../../src/model/controls.ts";

function entity(entity_id: string, attributes: Record<string, unknown> = {}): HassEntity {
  return { entity_id, state: "on", attributes, last_changed: "", last_updated: "" };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("controlProblem", () => {
  it("wants actions, except for a heating history", () => {
    expect(controlProblem({ targets: {} })).toBe("actions");
    expect(controlProblem({ actions: [], targets: {} })).toBe("actions");
    expect(controlProblem({ actions: "x", targets: {} })).toBe("actions");
    expect(controlProblem({ type: "history" })).toBeNull();
  });

  it("wants a compass to have sides", () => {
    expect(controlProblem({ actions: [{ id: "a" }] })).toBe("targets");
    expect(controlProblem({ type: "compass", actions: [{ id: "a" }] })).toBe("targets");
    expect(controlProblem({ type: "buttons", actions: [{ id: "a" }] })).toBeNull();
    expect(controlProblem({ actions: [{ id: "a" }], targets: { north: {} } })).toBeNull();
  });
});

describe("isCompass, controlName, controlActions", () => {
  it("is a compass unless it says otherwise", () => {
    expect(isCompass({})).toBe(true);
    expect(isCompass({ type: "" })).toBe(true);
    expect(isCompass({ type: "buttons" })).toBe(false);
  });

  it("names the control as the YAML does", () => {
    expect(controlName({ name: "Blinds" })).toBe("Blinds");
    expect(controlName({ name: 7 })).toBe("7");
    expect(controlName({})).toBe("");
  });

  it("reads every action, what is no mapping as an empty one", () => {
    expect(controlActions({ actions: [{ id: "a" }, "b"] })).toEqual([{ id: "a" }, {}]);
    expect(controlActions({})).toEqual([]);
  });
});

describe("controlShown", () => {
  it("shows on every tab when it names none", () => {
    expect(controlShown({}, "lights")).toBe(true);
  });

  it("shows only on the tabs it names", () => {
    expect(controlShown({ tab: "lights" }, "lights")).toBe(true);
    expect(controlShown({ tab: ["a", "b"] }, "b")).toBe(true);
    expect(controlShown({ tab: "a" }, "b")).toBe(false);
    expect(controlShown({ tab: "a" }, undefined)).toBe(false);
    expect(controlShown({}, "a")).toBe(true);
  });
});

describe("controlCorner", () => {
  it("reads a corner, and a side alone as its middle", () => {
    expect(controlCorner("top-right")).toEqual(["top", "right"]);
    expect(controlCorner("bottom")).toEqual(["bottom", "center"]);
    expect(controlCorner("-")).toEqual(["", ""]);
  });
});

describe("controlItems", () => {
  const ctl = {
    actions: [
      { id: "open", do: "open", items: ["cover.a", { entity: "cover.b" }] },
      { id: "close", do: "close" },
      { id: "half", do: { position: 50 } },
      { id: "loop", do: "on" },
    ],
    targets: {
      north: {
        open: ["cover.n1", { entity: "cover.n2", do: "close" }, { delay: 1 }, 5],
        close: { same_as: "open" },
        half: { same_list_as: "open" },
        loop: { same_as: "loop" },
      },
      south: { open: "cover.s1", close: { same_as: "nothing" }, half: { same_list_as: "none" } },
      all: { open: { from: ["north", "south", null] } },
      [7]: { open: "cover.seven" },
      odd: "x",
    },
  };
  const act = (id: string): Record<string, unknown> =>
    controlActions(ctl).find((a) => a.id === id) ?? {};

  it("runs an action's own items when there is no side", () => {
    expect(controlItems(ctl, null, act("open"))).toEqual([
      { entity: "cover.a", do: "open" },
      { entity: "cover.b", do: "open" },
    ]);
    expect(controlItems(ctl, "", act("open"))).toHaveLength(2);
    expect(controlItems(ctl, null, act("close"))).toEqual([]);
  });

  it("runs a side's items as the action, keeping what an item says itself", () => {
    expect(controlItems(ctl, "north", act("open"))).toEqual([
      { entity: "cover.n1", do: "open" },
      { entity: "cover.n2", do: "close" },
      { delay: 1 },
      5,
    ]);
  });

  it("takes another action's items as they are, or its list as this action", () => {
    expect(controlItems(ctl, "north", act("close"))[0]).toEqual({ entity: "cover.n1", do: "open" });
    expect(controlItems(ctl, "north", act("half"))[0]).toEqual({
      entity: "cover.n1",
      do: { position: 50 },
    });
    expect(controlItems(ctl, "south", act("close"))).toEqual([]);
    expect(controlItems(ctl, "south", act("half"))).toEqual([]);
  });

  it("takes other sides together, a side that is none as the action's own", () => {
    expect(controlItems(ctl, "all", act("open")).map(itemEntity)).toEqual([
      "cover.n1",
      "cover.n2",
      undefined,
      undefined,
      "cover.s1",
      "cover.a",
      "cover.b",
    ]);
  });

  it("reads a side that is a number by its name", () => {
    const c = { ...ctl, targets: { all: { open: { from: [7] } }, 7: { open: "cover.seven" } } };
    expect(controlItems(c, "all", act("open"))).toEqual([{ entity: "cover.seven", do: "open" }]);
  });

  it("runs a side's one item given as a mapping", () => {
    const c = { actions: [{ id: "a", do: "on" }], targets: { east: { a: { entity: "light.e" } } } };
    expect(controlItems(c, "east", { id: "a", do: "on" })).toEqual([
      { entity: "light.e", do: "on" },
    ]);
  });

  it("stops going round in circles", () => {
    expect(controlItems(ctl, "north", act("loop"))).toEqual([]);
  });

  it("has nothing for a side that is no mapping", () => {
    expect(controlItems(ctl, "odd", act("open"))).toEqual([]);
    expect(controlItems({}, "north", { id: "x" })).toEqual([]);
  });
});

describe("itemEntity", () => {
  it("reads the entity of an item", () => {
    expect(itemEntity("light.a")).toBe("light.a");
    expect(itemEntity({ entity: "light.a" })).toBe("light.a");
    expect(itemEntity({ entity: 3 })).toBeUndefined();
    expect(itemEntity(4)).toBeUndefined();
  });
});

describe("controlSteps", () => {
  it("calls each service once for its entities, up to a delay or an action", () => {
    const steps = [
      ...controlSteps([
        { entity: "cover.a", do: "open" },
        { entity: "cover.b", do: "open" },
        { entity: "cover.c", do: { position: 30 } },
        { delay: "2" },
        { entity: "light.a", do: "on" },
        { action: "notify.example", data: { message: "hi" }, target: { device_id: "d1" } },
        { entity: "light.b", do: "off" },
        { delay: "soon" },
        "scene.evening",
        "script.night",
        "automation.morning",
      ]),
    ];
    expect(steps).toEqual([
      {
        kind: "call",
        domain: "cover",
        service: "open_cover",
        data: { entity_id: ["cover.a", "cover.b"] },
      },
      {
        kind: "call",
        domain: "cover",
        service: "set_cover_position",
        data: { position: 30, entity_id: "cover.c" },
      },
      { kind: "delay", ms: 2000 },
      { kind: "call", domain: "homeassistant", service: "turn_on", data: { entity_id: "light.a" } },
      {
        kind: "call",
        domain: "notify",
        service: "example",
        data: { message: "hi", device_id: "d1" },
      },
      {
        kind: "call",
        domain: "homeassistant",
        service: "turn_off",
        data: { entity_id: "light.b" },
      },
      { kind: "delay", ms: 0 },
      { kind: "call", domain: "scene", service: "turn_on", data: { entity_id: "scene.evening" } },
      { kind: "call", domain: "script", service: "turn_on", data: { entity_id: "script.night" } },
      {
        kind: "call",
        domain: "automation",
        service: "trigger",
        data: { entity_id: "automation.morning" },
      },
    ]);
  });

  it("moves curtains every way they move", () => {
    const run = (d: unknown): string[] =>
      [...controlSteps([{ entity: "cover.a", do: d }])].map((s) =>
        s.kind === "call" ? s.service : "delay",
      );
    expect(run("on")).toEqual(["open_cover"]);
    expect(run("close")).toEqual(["close_cover"]);
    expect(run("off")).toEqual(["close_cover"]);
    expect(run("toggle")).toEqual(["toggle"]);
    expect(run("stop")).toEqual(["stop_cover"]);
    expect(run("dance")).toEqual([]);
  });

  it("dims only a light", () => {
    expect([...controlSteps([{ entity: "light.a", do: { brightness: 40 } }])]).toEqual([
      {
        kind: "call",
        domain: "light",
        service: "turn_on",
        data: { brightness_pct: 40, entity_id: "light.a" },
      },
    ]);
    expect([...controlSteps([{ entity: "switch.a", do: { brightness: 40 } }])]).toEqual([]);
  });

  it("switches anything else on, off or over", () => {
    const run = (d: unknown): string[] =>
      [...controlSteps([{ entity: "switch.a", do: d }])].map((s) =>
        s.kind === "call" ? s.service : "delay",
      );
    expect(run("open")).toEqual(["turn_on"]);
    expect(run("close")).toEqual(["turn_off"]);
    expect(run("toggle")).toEqual(["toggle"]);
    expect(run(["on"])).toEqual([]);
    expect(run("dance")).toEqual([]);
  });

  it("says an item with nothing to do, and leaves out what is no item", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect([...controlSteps(["light.a", { entity: "light.b" }, null, 3, { entity: "" }])]).toEqual(
      [],
    );
    expect(warn).toHaveBeenCalledWith("house-view-card: controls: light.a has no do:");
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("calls an action without a service by its domain alone", () => {
    expect([...controlSteps([{ action: "example" }])]).toEqual([
      { kind: "call", domain: "example", service: "", data: {} },
    ]);
  });
});

describe("controlCovers", () => {
  const ctl = {
    actions: [{ id: "a" }, { id: "b" }],
    targets: {
      north: { a: ["cover.n", "light.x", { delay: 1 }], b: "scene.morning" },
      south: { a: "scene.unknown", b: "scene.empty" },
    },
  };
  const states = {
    "scene.morning": entity("scene.morning", { entity_id: ["cover.m", "light.m", 5] }),
    "scene.empty": entity("scene.empty"),
  };

  it("picks out the curtains a side names, and those its scenes set", () => {
    expect([...controlCovers(ctl, "north", states)]).toEqual(["cover.n", "cover.m"]);
    expect([...controlCovers(ctl, "south", states)]).toEqual([]);
  });

  it("picks out every side's for all", () => {
    expect([...controlCovers(ctl, "all", states)]).toEqual(["cover.n", "cover.m"]);
    expect([...controlCovers({ actions: [] }, "all", states)]).toEqual([]);
  });
});

describe("the compass", () => {
  it("knows the four sides", () => {
    expect(sideVector("north")).toEqual([0, 1]);
    expect(sideVector("south")).toEqual([0, -1]);
    expect(sideVector("east")).toEqual([1, 0]);
    expect(sideVector("west")).toEqual([-1, 0]);
    expect(sideVector("up")).toBeUndefined();
    expect(sideVector("toString")).toBeUndefined();
  });

  it("points at the sun", () => {
    const [x, y] = sunVector(90);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
  });

  it("places on the ring", () => {
    expect(ringPoint(0)).toEqual([50 + RING_R, 50]);
    expect(ringPoint(0, 10)).toEqual([60, 50]);
  });

  it("draws a side's arc and the whole ring", () => {
    expect(sideArc(0)).toMatch(/^M[\d.]+ -?[\d.]+ A39 39 0 0 1 [\d.]+ [\d.]+$/);
    expect(ringArc()).toBe("M11 50 A39 39 0 1 1 89 50 A39 39 0 1 1 11 50");
  });
});

describe("targetText", () => {
  it("says all of them", () => {
    expect(targetText("Blinds", "all", 3)).toBe("All 3 blinds");
    expect(targetText("Blinds", "all", 1)).toBe("All blinds");
    expect(targetText("", "all", 0)).toBe("All");
  });

  it("says a side and how many are there", () => {
    expect(targetText("Blinds", "north", 2)).toBe("North side · 2 blinds");
    expect(targetText("Blinds", "east", 1)).toBe("East side · 1 blind");
    expect(targetText("", "west", 1)).toBe("West side · 1 item");
    expect(targetText("", "south", 0)).toBe("South side");
  });
});

describe("panelKind", () => {
  it("pops by its button unless the card is compact", () => {
    expect(panelKind(false, { width: 100, height: 100 }, { width: 50, height: 50 })).toBe("pop");
    expect(panelKind(undefined, { width: 100, height: 100 }, { width: 50, height: 50 })).toBe(
      "pop",
    );
  });

  it("goes where the house leaves more room", () => {
    expect(panelKind(true, { width: 100, height: 100 }, { width: 50, height: 90 })).toBe("side");
    expect(panelKind(true, { width: 100, height: 100 }, { width: 90, height: 50 })).toBe("bottom");
  });
});

describe("slideAway", () => {
  const card = { left: 0, right: 1000, top: 0, bottom: 800 };
  const box = (l: number, t: number, w: number, h: number): Box => ({
    l,
    r: l + w,
    t,
    b: t + h,
  });

  it("stays when nothing picked out is under the panel", () => {
    expect(slideAway(box(0, 600, 400, 200), [box(500, 100, 20, 20)], card)).toEqual([0, 0]);
    expect(slideAway(box(0, 600, 400, 200), [], card)).toEqual([0, 0]);
  });

  it("slides the shortest way that keeps everything on the card", () => {
    expect(slideAway(box(0, 600, 400, 200), [box(390, 700, 20, 20)], card)).toEqual([11, 0]);
    expect(slideAway(box(600, 0, 400, 200), [box(600, 150, 20, 20)], card)).toEqual([-21, 0]);
  });

  it("prefers a way that keeps it on the card over a shorter one", () => {
    expect(slideAway(box(0, 0, 1000, 100), [box(400, 90, 20, 20)], card)).toEqual([0, 11]);
  });

  it("slides the shortest way when none keeps it on the card", () => {
    const d = slideAway(box(0, 0, 1000, 800), [box(400, 400, 20, 20)], card);
    expect(d).toEqual([0, 401]);
  });

  it("slides left and up too", () => {
    expect(slideAway(box(600, 0, 400, 800), [box(610, 400, 20, 20)], card)).toEqual([-31, 0]);
  });
});

describe("the card's own name of a do:", () => {
  it("is the card's word for each do: it knows, a position and a brightness", () => {
    expect(["open", "close", "on", "off", "toggle", "stop"].map(doName)).toEqual([
      "Open",
      "Close",
      "Turn on",
      "Turn off",
      "Toggle",
      "Stop",
    ]);
    expect(doName({ position: 40 })).toBe("40 % open");
    expect(doName({ brightness: 10 })).toBe("Light 10 %");
  });

  it("is in Home Assistant's language", () => {
    useLanguage({ language: "da" });
    expect(["open", "close", "on", "off"].map(doName)).toEqual(["Åbn", "Luk", "Tænd", "Sluk"]);
  });

  it("is none for a do: it does not know, or none", () => {
    expect(doName("dance")).toBeUndefined();
    expect(doName(undefined)).toBeUndefined();
    expect(doName({ position: "half" })).toBeUndefined();
  });
});
