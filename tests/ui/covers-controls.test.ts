import { afterEach, describe, expect, it, vi } from "vitest";
import { MANIFEST, mount } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { HeatHistory } from "../../src/ui/heat.ts";
import type { HouseView } from "../../src/ui/card.ts";
import { Controls } from "../../src/ui/controls.ts";

const COVERS = [
  { type: "cover", entity: "cover.south", at: [0.2, 0.8] },
  { type: "cover", top: "cover.west_top", bottom: "cover.west_bottom", at: [0.1, 0.5] },
  {
    type: "cover",
    entity: "cover.garage",
    kind: "garage",
    at: [0.5, 0.5],
    door: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  },
];

const COMPASS = {
  name: "Curtains",
  icon: "mdi:blinds",
  position: "top-right",
  actions: [
    { id: "close", name: "Close", do: "close" },
    { id: "open", icon: "mdi:sun", color: "#fff", do: "open" }, // named by its do:
    { id: "nothing" },
  ],
  targets: {
    south: { close: ["cover.south"], open: ["cover.south"] },
    west: { close: [{ delay: 1 }, "cover.west_top"] },
    all: { close: { from: ["south", "west"] } },
    up: {},
  },
};

const PLAIN = {
  type: "plain",
  name: "Lights",
  tab: "house",
  actions: [
    { name: "Off", items: [{ action: "light.turn_off", target: { entity_id: "light.hall" } }] },
    { name: "Empty" },
  ],
};

const HISTORY = { type: "history", name: "Heat", position: "bottom" };

const STATES: Record<string, StateSpec> = {
  "cover.south": ["open", { current_position: 100 }],
  "cover.west_top": ["open", { current_position: 0 }],
  "cover.west_bottom": ["open", { current_position: 100 }],
  "cover.garage": ["closed", { current_position: 0 }],
  "sun.sun": ["above_horizon", { azimuth: 180 }],
};

async function card(
  controls: unknown[],
  states: Record<string, StateSpec> = STATES,
  more: Record<string, unknown> = {},
  manifest: unknown = MANIFEST,
) {
  const m = await mount(
    { tabs: [{ id: "house", name: "House", items: COVERS }], controls, ...more },
    states,
    manifest,
  );
  return { card: m.card, calls: () => m.hass.calls };
}

function fab(c: HouseView, i: number): HTMLButtonElement {
  const f = c.controls.buttons[i]?.fab;
  if (!f) throw new Error(`no control ${String(i)}`);
  return f;
}

function panel(c: HouseView): HTMLElement {
  const p = c.controls.panel?.el;
  if (!p) throw new Error("no panel");
  return p;
}

function q(root: ParentNode, sel: string): HTMLElement {
  const e = root.querySelector<HTMLElement>(sel);
  if (!e) throw new Error(`no ${sel}`);
  return e;
}

function qb(root: ParentNode, sel: string): HTMLButtonElement {
  const e = root.querySelector(sel);
  if (!(e instanceof HTMLButtonElement)) throw new Error(`no button ${sel}`);
  return e;
}

function byLabel(root: ParentNode, label: string): HTMLButtonElement {
  const b = [...root.querySelectorAll<HTMLButtonElement>(".big button")].find(
    (x) => x.textContent.trim() === label,
  );
  if (!b) throw new Error(`no action ${label}`);
  return b;
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return DOMRect.fromRect({ x: left, y: top, width, height });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the controls in the card's corners", () => {
  it("leave out, and say, a control without actions or a compass without targets", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card: c } = await card([{ name: "Nothing" }, { name: "Lost", actions: [{ id: "a" }] }]);
    expect(c.controls.buttons).toEqual([]);
    expect(warn).toHaveBeenCalledWith("house-view-card: controls: a control has no actions", {
      name: "Nothing",
    });
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: controls: a compass control has no targets",
      {
        name: "Lost",
        actions: [{ id: "a" }],
      },
    );
  });

  it("stand in their corners, side by side, and only on their tab", async () => {
    const { card: c } = await card([
      COMPASS,
      PLAIN,
      { ...PLAIN, name: "", tab: undefined },
      HISTORY,
      { ...HISTORY, name: "Heat 2" },
      { ...PLAIN, tab: "garden" },
    ]);
    const [compass, plain, nameless, hist, hist2, garden] = c.controls.buttons.map((x) => x.fab);
    expect(compass?.title).toBe("Curtains");
    expect(nameless?.getAttribute("aria-label")).toBe("Actions");
    expect(compass?.style.top).toBe("12px");
    expect(compass?.style.right).toBe("calc(12px + 0 * (100% + 10px))");
    expect(plain?.style.left).toBe("calc(12px + 0 * (100% + 10px))");
    expect(nameless?.style.left).toBe("calc(12px + 1 * (100% + 10px))");
    expect(hist?.style.bottom).toBe("12px");
    expect(hist?.style.left).toBe("50%");
    expect(hist?.style.translate).toBe("calc(-50% + 0 * (100% + 10px)) 0");
    expect(hist2?.style.translate).toBe("calc(-50% + 1 * (100% + 10px)) 0");
    expect(garden?.hidden).toBe(true);
    expect(c.controls.buttons[0]?.pos).toEqual(["top", "right"]);
  });
});

describe("a compass's panel", () => {
  it("opens by its button, with the sun, the sides and all of them, and closes by it again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card: c } = await card([COMPASS]);
    fab(c, 0).click();
    const p = panel(c);
    expect(p.className).toBe("cpanel pop");
    expect(fab(c, 0).classList.contains("on")).toBe(true);
    expect(q(p, ".sun line")).not.toBeNull();
    expect([...p.querySelectorAll(".dir")].map((b) => b.textContent)).toEqual(["S", "W"]);
    expect(warn).toHaveBeenCalledWith("house-view-card: controls: no direction called up");
    expect(q(p, ".mh").classList.contains("sel")).toBe(true);
    expect(q(p, ".arc").getAttribute("d")).not.toBe("");
    expect(q(p, ".tgt").textContent).toBe("All 2 curtains");
    expect(c.covers.markers.map((x) => x.b.className.includes(" hl"))).toEqual([true, true, false]);
    expect(c.covers.markers[2]?.door?.svg.classList.contains("dim")).toBe(true);
    expect(byLabel(p, "nothing").disabled).toBe(true);
    expect(byLabel(p, "Close").disabled).toBe(false);
    expect(byLabel(p, "Open").disabled).toBe(true);
    fab(c, 0).click();
    expect(c.controls.panel).toBeNull();
    expect(p.isConnected).toBe(false);
    expect(
      c.covers.markers.some((x) => x.b.classList.contains("hl") || x.b.classList.contains("dim")),
    ).toBe(false);
  });

  it("picks a side, and runs its actions there, then closes", async () => {
    const { card: c, calls } = await card([COMPASS]);
    fab(c, 0).click();
    const p = panel(c);
    const [south, west] = [...p.querySelectorAll<HTMLButtonElement>(".dir")];
    south?.click();
    expect(south?.classList.contains("sel")).toBe(true);
    expect(q(p, ".mh").classList.contains("sel")).toBe(false);
    expect(q(p, ".tgt").textContent).toBe("South side · 1 curtain");
    expect(byLabel(p, "Open").disabled).toBe(false);
    qb(p, ".mh").click();
    expect(q(p, ".tgt").textContent).toBe("All 2 curtains");
    south?.click();
    vi.useFakeTimers();
    byLabel(p, "nothing").click();
    byLabel(p, "Open").click();
    expect(calls().at(-1)).toEqual({
      domain: "cover",
      service: "open_cover",
      data: { entity_id: "cover.south" },
    });
    vi.advanceTimersByTime(900);
    expect(c.controls.panel).toBeNull();
    fab(c, 0).click();
    const p2 = panel(c);
    [...p2.querySelectorAll<HTMLButtonElement>(".dir")][1]?.click();
    expect(west).not.toBe(p2.querySelector(".dir"));
    const n = calls().length;
    byLabel(p2, "Close").click();
    await vi.advanceTimersByTimeAsync(999);
    expect(calls().length).toBe(n);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls().at(-1)).toMatchObject({
      service: "close_cover",
      data: { entity_id: "cover.west_top" },
    });
  });

  it("closes on a tap anywhere else on the card, not on itself or its button", async () => {
    const { card: c } = await card([COMPASS]);
    c._card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    fab(c, 0).click();
    const p = panel(c);
    q(p, ".tgt").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    fab(c, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    expect(c.controls.panel).not.toBeNull();
    c._stage.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    expect(c.controls.panel).toBeNull();
  });

  it("shows a moon at night, the house's own part of the picture, and no all without its targets", async () => {
    const { card: c } = await card(
      [{ ...COMPASS, targets: { west: COMPASS.targets.west, south: COMPASS.targets.south } }],
      { ...STATES, "sun.sun": ["below_horizon", { azimuth: 0 }] },
      {},
      { ...MANIFEST, view: [0.25, 0, 0.75, 0.5] },
    );
    fab(c, 0).click();
    const p = panel(c);
    expect(p.querySelector(".sun path")).not.toBeNull();
    const mh = qb(p, ".mh");
    expect(mh.disabled).toBe(true);
    expect(mh.style.aspectRatio).toBe("500 / 300");
    expect(q(p, ".mw").style.left).toBe("-50%");
    expect(q(p, ".dir.sel").textContent).toBe("W");
  });

  it("has no sun without one, and nothing picked without sides", async () => {
    const { card: c } = await card(
      [
        { ...COMPASS, targets: { all: {} } },
        { ...COMPASS, targets: { x: {} } },
        { ...COMPASS, targets: { all: null } },
      ],
      {},
    );
    fab(c, 0).click();
    expect(panel(c).querySelector(".sun")).toBeNull();
    expect(q(panel(c), ".tgt").textContent).toBe("All curtains");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fab(c, 1).click();
    expect(q(panel(c), ".tgt").textContent).toBe("X side");
    expect(q(panel(c), ".arc").getAttribute("d")).toBe("");
    fab(c, 2).click();
    expect(q(panel(c), ".tgt").textContent).toBe("");
    const close = byLabel(panel(c), "Close");
    expect(close.disabled).toBe(false);
    close.click();
    expect(close.querySelector(".ok")).toBeNull();
    expect(c.controls.panel).not.toBeNull();
    c._hass = undefined;
    expect(c.controls.targets(COMPASS, "all")).toEqual(new Set(["cover.south", "cover.west_top"]));
  });

  it("lies by its button, on whichever corner it is in", async () => {
    const { card: c } = await card([COMPASS, { ...COMPASS, position: "bottom-left" }]);
    vi.spyOn(c._card, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    vi.spyOn(fab(c, 0), "getBoundingClientRect").mockReturnValue(rect(740, 12, 48, 48));
    vi.spyOn(fab(c, 1), "getBoundingClientRect").mockReturnValue(rect(4, 540, 48, 48));
    fab(c, 0).click();
    expect(panel(c).style.top).toBe("72px");
    expect(panel(c).style.right).toBe("12px");
    fab(c, 1).click();
    expect(panel(c).style.bottom).toBe("72px");
    expect(panel(c).style.left).toBe("12px");
    c.controls.open({ ctl: COMPASS, fab: fab(c, 1) });
    expect(panel(c).style.bottom).toBe("72px");
  });

  it("lies along the side or the bottom on a phone", async () => {
    const { card: c } = await card([COMPASS]);
    c._compact = true;
    vi.spyOn(c._card, "getBoundingClientRect").mockReturnValue(rect(0, 0, 400, 800));
    const stage = vi.spyOn(c._stage, "getBoundingClientRect").mockReturnValue(rect(0, 0, 400, 300));
    fab(c, 0).click();
    expect(panel(c).className).toBe("cpanel bottom");
    stage.mockReturnValue(rect(0, 0, 100, 800));
    c.controls.open(c.controls.buttons[0] ?? { ctl: {}, fab: fab(c, 0) });
    expect(panel(c).className).toBe("cpanel side");
  });
});

describe("a plain control's panel", () => {
  it("lists its actions by name, and runs one", async () => {
    const { card: c, calls } = await card([PLAIN]);
    fab(c, 0).click();
    const p = panel(c);
    expect(p.className).toBe("cpanel pop plain");
    expect(q(p, ".tgt").textContent).toBe("Lights");
    expect(byLabel(p, "Empty").disabled).toBe(true);
    byLabel(p, "Off").click();
    expect(calls().at(-1)).toEqual({
      domain: "light",
      service: "turn_off",
      data: { entity_id: "light.hall" },
    });
  });
});

describe("the heating history's control", () => {
  it("opens the heating history, and closes it by its button or a tap away, but not on the heat map", async () => {
    const pn = document.createElement("div");
    let shown: HTMLElement | null = null;
    const open = vi.spyOn(HeatHistory.prototype, "open").mockImplementation(() => {
      shown = pn;
    });
    vi.spyOn(HeatHistory.prototype, "el", "get").mockImplementation(() => shown);
    const close = vi.spyOn(HeatHistory.prototype, "close").mockImplementation(() => undefined);
    const { card: c } = await card([HISTORY]);
    fab(c, 0).click();
    expect(open).toHaveBeenCalledWith(HISTORY);
    expect(c.controls.panel).toEqual({ el: pn, c: c.controls.buttons[0], heat: true });
    expect(fab(c, 0).classList.contains("on")).toBe(true);
    c._ui.appendChild(pn);
    const lab = document.createElement("div");
    lab.className = "hlab";
    const map = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    map.setAttribute("class", "hmap");
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    map.append(poly, line);
    c._world.append(lab, map);
    lab.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    poly.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    expect(c.controls.panel).not.toBeNull();
    line.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
    expect(c.controls.panel).toBeNull();
    expect(close).toHaveBeenCalledWith(true);
    expect(fab(c, 0).classList.contains("on")).toBe(false);
    fab(c, 0).click();
    fab(c, 0).click();
    expect(c.controls.panel).toBeNull();
  });

  it("forgets the panel when the heating history closes by itself", async () => {
    const pn = document.createElement("div");
    vi.spyOn(HeatHistory.prototype, "open").mockImplementation(() => undefined);
    vi.spyOn(HeatHistory.prototype, "el", "get").mockReturnValue(pn);
    const { card: c } = await card([HISTORY]);
    fab(c, 0).click();
    c.controls.heat?.onclose?.();
    expect(c.controls.panel).toBeNull();
    expect(fab(c, 0).classList.contains("on")).toBe(false);
    c.controls.heat?.onclose?.();
    expect(c.controls.panel).toBeNull();
  });

  it("opens no panel when the heating history shows none", async () => {
    vi.spyOn(HeatHistory.prototype, "open").mockImplementation(() => undefined);
    vi.spyOn(HeatHistory.prototype, "el", "get").mockReturnValue(null);
    const { card: c } = await card([HISTORY]);
    fab(c, 0).click();
    expect(c.controls.panel).toBeNull();
    expect(fab(c, 0).classList.contains("on")).toBe(false);
  });
});

describe("the house beside a panel", () => {
  function reduce(on: boolean): void {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: on } as MediaQueryList);
  }

  it("glides into what a panel along the bottom or the side leaves", async () => {
    reduce(false);
    const { card: c } = await card([]);
    const el = document.createElement("div");
    c._ui.appendChild(el);
    vi.spyOn(c._card, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    const r = vi.spyOn(el, "getBoundingClientRect").mockReturnValue(rect(0, 400, 800, 200));
    const sr = vi
      .spyOn(c._stage, "getBoundingClientRect")
      .mockReturnValueOnce(rect(0, 0, 800, 600))
      .mockReturnValueOnce(rect(100, 0, 600, 400));
    const anim = vi.fn();
    c._stage.animate = anim;
    c.controls.pad(el);
    expect(c._uiPad).toEqual({ left: 0, bottom: 208 });
    expect(anim).toHaveBeenCalledTimes(1);
    expect(anim.mock.calls[0]?.[0]).toEqual([
      { transformOrigin: "0 0", translate: "-100px 0px", scale: String(800 / 600) },
      { transformOrigin: "0 0", translate: "0 0", scale: "1" },
    ]);
    c.controls.pad(el);
    expect(anim).toHaveBeenCalledTimes(1);
    r.mockReturnValue(rect(0, 0, 300, 600));
    sr.mockReturnValue(rect(0, 0, 0, 0));
    c.controls.pad(el);
    expect(c._uiPad).toEqual({ left: 308, bottom: 0 });
    expect(anim).toHaveBeenCalledTimes(1);
    r.mockReturnValue(rect(-50, 700, 900, 10));
    c.controls.pad(el);
    expect(c._uiPad).toEqual({ left: 0, bottom: 0 });
    r.mockReturnValue(rect(-50, 0, 10, 600));
    c.controls.pad(el);
    expect(c._uiPad).toEqual({ left: 0, bottom: 0 });
    c.controls.pad(null);
    expect(c._uiPad).toBeNull();
  });

  it("jumps, without gliding, for reduced motion or an open room", async () => {
    const { card: c } = await card([]);
    const el = document.createElement("div");
    c._ui.appendChild(el);
    vi.spyOn(c._stage, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    const anim = vi.fn();
    c._stage.animate = anim;
    reduce(true);
    c.controls.pad(el);
    c.controls.pad(null);
    vi.restoreAllMocks();
    vi.spyOn(c._stage, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    c.rooms.current = { id: "x", items: [], outline: [], pack: {} };
    c.controls.pad(el);
    expect(anim).not.toHaveBeenCalled();
  });

  it("slides only as far as uncovers what the panel picks out", async () => {
    reduce(false);
    const { card: c } = await card([COMPASS]);
    vi.spyOn(c._card, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    const south = c.covers.markers[0]?.b;
    if (!south) throw new Error("no cover");
    vi.spyOn(south, "getBoundingClientRect").mockReturnValue(rect(20, 500, 20, 20));
    fab(c, 0).click();
    const p = panel(c);
    Object.defineProperty(p, "offsetWidth", { value: 300, configurable: true });
    Object.defineProperty(p, "offsetHeight", { value: 200, configurable: true });
    Object.defineProperty(p, "offsetTop", { value: 400, configurable: true });
    Object.defineProperty(p, "offsetLeft", { value: 0, configurable: true });
    c.controls.pan();
    expect(c._stage.style.translate).not.toBe("");
    expect(c._stage.style.transition).toBe("translate .35s cubic-bezier(.2, .7, .2, 1)");
    c._stage.style.transform = "scale(2)";
    c._stage.style.transition = "";
    c.controls.close();
    expect(c._stage.style.translate).toBe("");
    expect(c._stage.style.transition).toBe("");
  });

  it("stays put for a panel that is not in the page, an open room, or no house yet", async () => {
    reduce(true);
    const { card: c } = await card([COMPASS]);
    fab(c, 0).click();
    panel(c).remove();
    c._stage.style.translate = "5px 5px";
    c.controls.pan();
    expect(c._stage.style.translate).toBe("");
    expect(c._stage.style.transition).toBe("");
    fab(c, 0).click();
    fab(c, 0).click();
    c.rooms.current = { id: "x", items: [], outline: [], pack: {} };
    c.controls.pan();
    expect(c._stage.style.translate).toBe("");
    const bare = Object.create(c) as HouseView;
    Object.defineProperty(bare, "_stage", { value: undefined });
    new Controls(bare).pan();
  });
});
