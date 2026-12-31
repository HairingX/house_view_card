import { afterEach, describe, expect, it, vi } from "vitest";
import { ITEMS, STATES, house, pointer } from "../fixtures/covers.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import type { CoverItem } from "../../src/config/card.ts";
import type { HouseView } from "../../src/ui/card.ts";
import { mount, settle } from "../fixtures/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import type { RoomChip } from "../../src/ui/types.ts";

const ROOM = {
  type: "cover_room",
  id: "living",
  name: "Living room",
  scenes: ["scene.living_cosy", "scene.living_bright", "scene.gone"],
  favorites: [
    "scene.living_cosy",
    { name: "Evening", icon: "mdi:weather-night", items: ["cover.roller"], do: "close" },
    { items: [{ entity: "cover.pane", do: "open" }] },
    { items: ["cover.pane"], do: "open" },
    5,
  ],
};

const WITH_FAVS = [...ITEMS.slice(0, 5), ROOM];

function sheet(card: HouseView): HTMLElement {
  const s = card.windows.el;
  if (!s) throw new Error("no window open");
  return s;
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

function chip(card: HouseView): RoomChip {
  const r = card.covers.chips[0];
  if (!r) throw new Error("no room");
  return r;
}

function noEntity(c: CoverItem): CoverItem {
  const copy = { ...c };
  delete copy.entity;
  return copy;
}

function buttons(root: ParentNode, sel = "button"): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>(sel)];
}

function byText(root: ParentNode, text: string, sel = "button"): HTMLButtonElement {
  const b = buttons(root, sel).find((x) => x.textContent.trim() === text);
  if (!b) throw new Error(`no button ${text}`);
  return b;
}

function frames(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(".wins .frame:not(.wpane)")];
}

function box(f: HTMLElement): void {
  vi.spyOn(f, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 50, height: 100 }),
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a room's window", () => {
  it("shows its favorites, runs a scene or a list, and marks the scene that ran last", async () => {
    const h = await house(WITH_FAVS);
    h.card.covers.sceneSheet(chip(h.card));
    const s = sheet(h.card);
    const favs = buttons(s, ".favs button");
    // a list without a name of its own is named by its do:, else just a scene
    expect(favs.map((b) => b.textContent.trim())).toEqual(["Cosy", "Evening", "Scene", "Open"]);
    expect(favs[0]?.classList.contains("cur")).toBe(true);
    expect(favs[1]?.classList.contains("cur")).toBe(false);
    expect(q(s, "h3 span .sub").textContent).toBe("· Cosy");
    favs[0]?.click();
    expect(h.calls().at(-1)).toEqual({
      domain: "scene",
      service: "turn_on",
      data: { entity_id: "scene.living_cosy" },
    });
    favs[1]?.click();
    await vi.waitFor(() => {
      expect(h.calls().at(-1)).toMatchObject({
        domain: "cover",
        data: { entity_id: "cover.roller" },
      });
    });
    favs[2]?.click();
    await vi.waitFor(() => {
      expect(h.calls().at(-1)).toMatchObject({
        service: "open_cover",
        data: { entity_id: "cover.pane" },
      });
    });
  });

  it("folds the other scenes away, and runs one on a tap", async () => {
    const h = await house(WITH_FAVS);
    h.card.covers.sceneSheet(chip(h.card));
    const more = q(sheet(h.card), "details.more");
    expect(q(more, "summary").textContent).toBe("More scenes (1)");
    const b = byText(more, "Bright");
    b.click();
    expect(h.calls().at(-1)).toEqual({
      domain: "scene",
      service: "turn_on",
      data: { entity_id: "scene.living_bright" },
    });
  });

  it("calls them just scenes without favorites, and says nothing more when no scene ran", async () => {
    const h = await house(ITEMS, {
      ...STATES,
      "scene.living_cosy": ["unknown", { friendly_name: "Living room cosy" }],
      "scene.living_bright": ["unknown", { friendly_name: "Living room bright" }],
    });
    h.card.covers.sceneSheet(chip(h.card));
    const s = sheet(h.card);
    expect(q(s, "details.more summary").textContent).toBe("Scenes (2)");
    expect(s.querySelector(".favs")).toBeNull();
    expect(q(s, "h3 span .sub").textContent).toBe("");
  });

  it("puts the curtains that move first, and the protected ones apart below them", async () => {
    const h = await house();
    h.card.covers.sceneSheet(chip(h.card));
    const s = sheet(h.card);
    expect(frames(s).length).toBe(2);
    expect(q(s, ".sky").className).toBe("sky sep");
  });

  it("has no curtains or scenes for a room with none", async () => {
    const h = await house([{ type: "cover_room", id: "den", name: "Den", at: [0.5, 0.5] }]);
    h.card.covers.sceneSheet(chip(h.card));
    const s = sheet(h.card);
    expect(s.querySelector(".wins, .sky, details")).toBeNull();
  });
});

describe("a curtain's window", () => {
  it("is named after the curtain, and leads on to its room", async () => {
    const h = await house();
    const c = h.card.covers.items[1];
    if (!c) throw new Error("no curtain");
    h.card.covers.sheet(c, h.card.covers.room("living"));
    const s = sheet(h.card);
    expect(q(s, "h3 span").textContent).toBe("Tdbu");
    const room = qb(s, "button.room");
    expect(room.textContent).toBe("Living room: scenes and all curtains ›");
    room.click();
    expect(h.card.windows.key).toBe("scenes:living");
  });

  it("goes nowhere else for a curtain in no room, and takes its name from the YAML or the id", async () => {
    const h = await house();
    const c = h.card.covers.items[4];
    if (!c) throw new Error("no curtain");
    h.card.covers.sheet(c, null);
    expect(q(sheet(h.card), "h3 span").textContent).toBe("Cover.sliding");
    expect(sheet(h.card).querySelector("button.room")).toBeNull();
    h.card.covers.sheet({ ...c, name: "Patio" }, h.card.covers.room("study"));
    expect(q(sheet(h.card), "h3 span").textContent).toBe("Patio");
    expect(sheet(h.card).querySelector("button.room")).toBeNull();
  });

  it("is named from the YAML alone without Home Assistant", async () => {
    const h = await house();
    const c = h.card.covers.items[0];
    if (!c) throw new Error("no curtain");
    h.card._hass = undefined;
    h.card.covers.sheet(noEntity(c), null);
    expect(q(sheet(h.card), "h3 span").textContent).toBe("");
  });

  it("gathers a garage door with the others of its group under the group's name", async () => {
    const h = await house([
      {
        type: "cover",
        entity: "cover.gate_a",
        kind: "garage",
        at: [0.1, 0.1],
        group: "yard",
        group_name: "Yard",
      },
      {
        type: "cover",
        entity: "cover.gate_b",
        kind: "garage",
        at: [0.2, 0.1],
        group: "yard",
        group_name: "Yard",
      },
      { type: "cover", entity: "cover.garage", kind: "garage", at: [0.3, 0.1] },
    ]);
    const c = h.card.covers.items[0];
    if (!c) throw new Error("no door");
    h.card.covers.sheet(c, null);
    const s = sheet(h.card);
    expect(q(s, "h3 span").textContent).toBe("Yard");
    expect(s.querySelectorAll(".tile").length).toBe(2);
    expect(q(s, ".sky").className).toBe("sky");
  });
});

describe("a roof window, roof shade or garage door tile", () => {
  async function tile(states: Record<string, StateSpec> = STATES) {
    const h = await house(
      [
        { type: "cover", entity: "cover.pane", kind: "window", at: [0.1, 0.1] },
        { type: "cover", entity: "cover.shade", protect: true, name: "Roof shade", at: [0.2, 0.1] },
        { type: "cover", entity: "cover.garage", kind: "garage", at: [0.3, 0.1] },
      ],
      states,
    );
    const host = document.createElement("div");
    const [pane] = h.card.covers.items;
    if (!pane) throw new Error("no cover");
    h.card.windows.open("Covers");
    h.card.covers.skyControls(host, [...h.card.covers.items, noEntity(pane)]);
    return { ...h, host };
  }

  it("cannot be pressed while Home Assistant cannot reach it", async () => {
    const h = await tile({
      "cover.pane": "unavailable",
      "cover.shade": "unknown",
      "cover.garage": "open",
    });
    h.card.windows.redraw();
    const tiles = [...h.host.querySelectorAll(".tile")];
    expect(tiles.map((x) => q(x, ".st").textContent)).toEqual([
      "Unavailable",
      "Unknown",
      "Open",
      "Unavailable",
    ]);
    expect(tiles.map((x) => qb(x, "button.hold").disabled)).toEqual([true, false, false, true]);
    expect(tiles.map((x) => qb(x, ".row button").disabled)).toEqual([true, false, false, true]);
  });

  it("names each and says where it is, with a stop only while it moves", async () => {
    const h = await tile({
      "cover.pane": ["closed", { friendly_name: "Pane" }],
      "cover.shade": ["opening", { current_position: 30 }],
    });
    h.card.windows.redraw();
    const tiles = [...h.host.querySelectorAll(".tile")];
    expect(tiles.map((t) => q(t, ".hd span").textContent)).toEqual([
      "Pane",
      "Roof shade",
      "Cover.garage",
      "",
    ]);
    expect(tiles.map((t) => q(t, ".st").textContent)).toEqual([
      "Closed",
      "Opening…",
      "Unavailable",
      "Unavailable",
    ]);
    expect(tiles.map((t) => byText(t, "Stop").hidden)).toEqual([true, false, true, true]);
    expect(tiles.map((t) => t.querySelector("svg") !== null)).toEqual([true, true, true, true]);
    expect(q(tiles[1] ?? h.host, ".sn").textContent).toBe("");
  });

  it("closes and stops on a tap", async () => {
    const h = await tile();
    const t = q(h.host, ".tile");
    byText(t, "Close").click();
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "close_cover",
      data: { entity_id: "cover.pane" },
    });
    byText(t, "Stop").click();
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "stop_cover",
      data: { entity_id: "cover.pane" },
    });
  });

  it("opens only when held long enough", async () => {
    const h = await tile();
    vi.useFakeTimers();
    const open = qb(h.host, "button.hold");
    const before = h.calls().length;
    open.dispatchEvent(pointer("pointerdown"));
    expect(open.classList.contains("holding")).toBe(true);
    vi.advanceTimersByTime(1000);
    open.dispatchEvent(pointer("pointerup"));
    expect(open.classList.contains("holding")).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(h.calls().length).toBe(before);
    open.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(1200);
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "open_cover",
      data: { entity_id: "cover.pane" },
    });
    expect(open.classList.contains("holding")).toBe(false);
    // out of reach before the hold is over: nothing is sent
    const sent = h.calls().length;
    open.dispatchEvent(pointer("pointerdown"));
    h.set({ "cover.pane": "unavailable" });
    h.card.windows.redraw();
    vi.advanceTimersByTime(1200);
    expect(h.calls().length).toBe(sent);
    const menu = new MouseEvent("contextmenu", { cancelable: true });
    open.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it("names a cover without a name or Home Assistant by its id", async () => {
    const h = await house([
      { type: "cover", entity: "cover.pane", kind: "window", at: [0.1, 0.1] },
    ]);
    const c = h.card.covers.items[0];
    if (!c) throw new Error("no cover");
    h.card._hass = undefined;
    const host = document.createElement("div");
    h.card.covers.skyControls(host, [c, noEntity(c)]);
    expect([...host.querySelectorAll(".hd span:not(.st)")].map((s) => s.textContent)).toEqual([
      "Cover.pane",
      "",
    ]);
  });
});

describe("the curtains in a window", () => {
  async function room(
    extra: Record<string, unknown> = {},
    items: readonly Record<string, unknown>[] = ITEMS,
    states: Record<string, StateSpec> = STATES,
  ) {
    const h = await house(
      items.map((x) => (x.type === "cover_room" ? { ...x, ...extra } : x)),
      states,
    );
    h.card.covers.sceneSheet(chip(h.card));
    return { ...h, s: sheet(h.card) };
  }

  it("show each curtain's fabric where it is, and its handles where it goes", async () => {
    const h = await room();
    const [roller, tdbu] = frames(h.s);
    expect(roller?.querySelectorAll(".h").length).toBe(1);
    expect(tdbu?.querySelectorAll(".h").length).toBe(2);
    expect(q(roller ?? h.s, ".fab").style.height).toBe("0%");
    expect(q(tdbu ?? h.s, ".h b").textContent).toBe("100 % open");
    h.set({ "cover.roller": ["closing", { current_position: 100, target_position: 0 }] });
    h.card.windows.redraw();
    const w = roller?.parentElement;
    expect(w?.classList.contains("moving")).toBe(true);
    expect(q(roller ?? h.s, ".ghost").style.height).toBe("100%");
  });

  it("move a curtain to where it is dragged", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const roller = frames(h.s)[0];
    if (!roller) throw new Error("no frame");
    box(roller);
    roller.dispatchEvent(pointer("pointerdown", { clientY: 10 }));
    expect(roller.parentElement?.classList.contains("dragging")).toBe(true);
    roller.dispatchEvent(pointer("pointermove", { clientY: 40 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 140 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 40 }));
    roller.dispatchEvent(pointer("pointerup"));
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "set_cover_position",
      data: { entity_id: "cover.roller", position: 60 },
    });
    expect(roller.parentElement?.classList.contains("dragging")).toBe(false);
    const n = h.calls().length;
    roller.dispatchEvent(pointer("pointermove", { clientY: 70 }));
    roller.dispatchEvent(pointer("pointerup"));
    expect(h.calls().length).toBe(n);
  });

  it("move a top-down bottom-up curtain's nearer rail", async () => {
    const h = await room({}, ITEMS, {
      ...STATES,
      "cover.tdbu_top": ["open", { current_position: 20 }],
      "cover.tdbu_bottom": ["open", { current_position: 20 }],
    });
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const tdbu = frames(h.s)[1];
    if (!tdbu) throw new Error("no frame");
    box(tdbu);
    tdbu.dispatchEvent(pointer("pointerdown", { clientY: 5 }));
    tdbu.dispatchEvent(pointer("pointermove", { clientY: 30 }));
    tdbu.dispatchEvent(pointer("pointerup"));
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.tdbu_top", position: 30 } });
  });

  it("pick a curtain on a long press, and leave it where it was", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const vib = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vib, configurable: true });
    vi.useFakeTimers();
    const roller = frames(h.s)[0];
    if (!roller) throw new Error("no frame");
    box(roller);
    const n = h.calls().length;
    roller.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    roller.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 53 }));
    vi.advanceTimersByTime(480);
    roller.dispatchEvent(pointer("pointerup"));
    expect(h.calls().length).toBe(n);
    expect(roller.parentElement?.classList.contains("picked")).toBe(true);
    expect(q(h.s, ".wins").classList.contains("selecting")).toBe(true);
    expect(vib).toHaveBeenCalledWith(15);
    Reflect.deleteProperty(navigator, "vibrate");
    const tdbu = frames(h.s)[1];
    if (!tdbu) throw new Error("no frame");
    box(tdbu);
    tdbu.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    vi.advanceTimersByTime(480);
    tdbu.dispatchEvent(pointer("pointerup"));
    expect(tdbu.parentElement?.classList.contains("picked")).toBe(true);
    expect(roller.parentElement?.classList.contains("picked")).toBe(true);
  });

  it("take a short tap as no long press", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const roller = frames(h.s)[0];
    if (!roller) throw new Error("no frame");
    box(roller);
    roller.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    roller.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(480);
    expect(q(h.s, ".wins").classList.contains("selecting")).toBe(false);
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 100 } });
  });

  it("drag rather than pick when the finger moves", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const roller = frames(h.s)[0];
    if (!roller) throw new Error("no frame");
    box(roller);
    roller.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 70 }));
    vi.advanceTimersByTime(480);
    expect(q(h.s, ".wins").classList.contains("selecting")).toBe(false);
    roller.dispatchEvent(pointer("pointerup"));
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 30 } });
  });

  it("open and close all the way from their buttons", async () => {
    const h = await room();
    const w = frames(h.s)[0]?.parentElement;
    if (!w) throw new Error("no curtain");
    byText(w, "Close").click();
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 0 } });
    byText(w, "Open").click();
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 100 } });
  });

  it("say Åbn and Luk on their buttons when Home Assistant speaks Danish", async () => {
    const m = await mount({ tabs: [{ id: "covers", name: "Covers", items: ITEMS }] }, STATES);
    const hass = fakeHass(STATES, { language: "da" });
    m.host.hass = hass;
    await settle();
    const card = m.host.house;
    if (!card) throw new Error("no house");
    card.covers.sceneSheet(chip(card));
    const w = frames(sheet(card))[0]?.parentElement;
    if (!w) throw new Error("no curtain");
    byText(w, "Luk").click();
    expect(hass.calls.at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 0 } });
    byText(w, "Åbn").click();
    expect(hass.calls.at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 100 } });
  });

  it("are picked together, then follow the one moved", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const go = qb(h.s, ".wsel .go");
    const info = q(h.s, ".wsel small");
    const all = qb(h.s, ".wsel .pick button");
    const [roller, tdbu] = frames(h.s);
    if (!roller || !tdbu) throw new Error("no frames");
    const label = q(roller.parentElement ?? h.s, ".wn");
    label.click();
    expect(roller.parentElement?.classList.contains("picked")).toBe(false);
    go.click();
    expect(go.textContent).toBe("Done");
    expect(info.textContent).toBe("Tap curtains to move them together");
    expect(q(h.s, ".wsel .pick").hidden).toBe(false);
    all.click();
    expect(all.classList.contains("cur")).toBe(true);
    all.click();
    expect(all.classList.contains("cur")).toBe(false);
    label.click();
    expect(info.textContent).toBe("1 selected · move one, the others follow");
    q(tdbu, ".chk").dispatchEvent(pointer("pointerdown"));
    label.click();
    label.click();
    expect(all.classList.contains("cur")).toBe(true);
    box(tdbu);
    const before = h.calls().length;
    tdbu.dispatchEvent(pointer("pointerdown", { clientY: 90 }));
    tdbu.dispatchEvent(pointer("pointermove", { clientY: 20 }));
    tdbu.dispatchEvent(pointer("pointerup"));
    await vi.waitFor(() => {
      expect(
        h
          .calls()
          .slice(before)
          .map((c) => c.data),
      ).toEqual(
        expect.arrayContaining([
          { entity_id: "cover.tdbu_bottom", position: 80 },
          { entity_id: "cover.roller", position: 80 },
        ]),
      );
    });
    tdbu.dispatchEvent(pointer("pointerdown", { clientY: 0 }));
    tdbu.dispatchEvent(pointer("pointermove", { clientY: 10 }));
    tdbu.dispatchEvent(pointer("pointerup"));
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.tdbu_top", position: 10 } });
    const before2 = h.calls().length;
    byText(tdbu.parentElement ?? h.s, "Close").click();
    await vi.waitFor(() => {
      expect(
        h
          .calls()
          .slice(before2)
          .map((c) => c.data),
      ).toEqual(
        expect.arrayContaining([
          { entity_id: "cover.tdbu_bottom", position: 0 },
          { entity_id: "cover.roller", position: 0 },
        ]),
      );
    });
    go.click();
    expect(go.textContent).toBe("Select");
    expect(roller.parentElement?.classList.contains("picked")).toBe(false);
  });

  it("say when a mixed pick moves a top edge only on the top-down bottom-up ones", async () => {
    const h = await room();
    q(frames(h.s)[0] ?? h.s, ".chk").dispatchEvent(pointer("pointerdown"));
    q(h.s, ".wsel .go").click();
    qb(h.s, ".wsel .pick button").click();
    expect(q(h.s, ".wsel small").textContent).toBe(
      "2 selected · move one, the others follow · a top edge moves only the TDBU ones",
    );
  });

  it("stand in their groups, each picked whole by its own selector", async () => {
    const h = await room(
      {
        groups: [
          { name: "East", covers: ["cover.roller", "cover.sliding"] },
          { covers: ["cover.tdbu_bottom"] },
          { covers: ["cover.none"] },
        ],
      },
      ITEMS.map((x) => (x.entity === "cover.sliding" ? { ...x, cover_room: "living" } : x)),
    );
    const grps = [...h.s.querySelectorAll<HTMLElement>(".wgrp")];
    expect(q(h.s, ".wins").classList.contains("grouped")).toBe(true);
    expect(grps.map((g) => q(g, ".wgh span").textContent)).toEqual(["East", "Other"]);
    const [east, other] = grps;
    if (!east || !other) throw new Error("no groups");
    expect(east.querySelectorAll(".win").length).toBe(2);
    const pickEast = qb(east, ".gpick");
    pickEast.click();
    expect(q(h.s, ".wins").classList.contains("selecting")).toBe(true);
    expect(pickEast.className).toBe("gpick on");
    expect(east.classList.contains("picked")).toBe(true);
    expect(q(h.s, ".wsel .pick").hidden).toBe(true);
    q(east, ".wn").click();
    expect(pickEast.className).toBe("gpick some");
    pickEast.click();
    pickEast.click();
    expect(pickEast.className).toBe("gpick");
    q(h.s, ".wsel .go").click();
    qb(other, ".gpick").click();
    expect(qb(other, ".gpick").className).toBe("gpick on");
  });

  it("put a window that moves beside them, with its sash out while it is open", async () => {
    const h = await room({}, [
      {
        type: "cover",
        entity: "cover.pane",
        kind: "window",
        protect: false,
        at: [0.4, 0.2],
        cover_room: "living",
      },
      {
        type: "cover",
        entity: "cover.vent",
        kind: "window",
        protect: false,
        at: [0.5, 0.2],
        cover_room: "living",
      },
      { type: "cover_room", id: "living", name: "Living room", at: [0.5, 0.5] },
    ]);
    const panes = [...h.s.querySelectorAll<HTMLElement>(".wpane")];
    expect(panes.map((p) => p.classList.contains("open"))).toEqual([false, false]);
    expect([...h.s.querySelectorAll(".win .wn")].map((l) => l.firstChild?.textContent)).toEqual([
      "Pane",
      "cover.vent",
    ]);
    expect(h.s.querySelector(".wsel")).toBeNull();
    const w = panes[0]?.parentElement ?? h.s;
    byText(w, "Open").click();
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "open_cover",
      data: { entity_id: "cover.pane" },
    });
    byText(w, "Close").click();
    expect(h.calls().at(-1)).toEqual({
      domain: "cover",
      service: "close_cover",
      data: { entity_id: "cover.pane" },
    });
    h.set({ "cover.pane": "open" });
    h.card.windows.redraw();
    expect(panes[0]?.classList.contains("open")).toBe(true);
  });

  it("show a window without an entity as shut", async () => {
    const h = await room();
    const pane = h.card.covers.items[2];
    if (!pane) throw new Error("no window");
    const host = document.createElement("div");
    h.card.windows.open("Covers");
    h.card.covers.winControls(host, [noEntity(pane)]);
    h.card.windows.redraw();
    expect(q(host, ".wn").textContent).toBe("Unavailable");
    expect(q(host, ".wpane").classList.contains("open")).toBe(false);
  });

  it("move a lone curtain without waiting for a long press", async () => {
    const h = await house();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const c = h.card.covers.items[0];
    if (!c) throw new Error("no curtain");
    h.card.covers.sheet(c, null);
    const [roller] = frames(sheet(h.card));
    if (!roller) throw new Error("no frame");
    expect(sheet(h.card).querySelector(".wsel")).toBeNull();
    box(roller);
    roller.dispatchEvent(pointer("pointerdown", { clientY: 50 }));
    vi.advanceTimersByTime(480);
    roller.dispatchEvent(pointer("pointerup"));
    expect(h.calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 100 } });
  });

  it("move every picked top-down bottom-up curtain's top rail with the one dragged", async () => {
    const h = await room(
      {},
      [
        {
          type: "cover",
          top: "cover.tdbu_top",
          bottom: "cover.tdbu_bottom",
          at: [0.3, 0.2],
          cover_room: "living",
        },
        {
          type: "cover",
          top: "cover.twin_top",
          bottom: "cover.twin_bottom",
          at: [0.4, 0.2],
          cover_room: "living",
        },
        { type: "cover_room", id: "living", name: "Living room" },
      ],
      {
        "cover.tdbu_top": ["open", { current_position: 20 }],
        "cover.tdbu_bottom": ["open", { current_position: 20 }],
        "cover.twin_top": ["open", { current_position: 20 }],
        "cover.twin_bottom": ["open", { current_position: 20 }],
      },
    );
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const [one, two] = frames(h.s);
    if (!one || !two) throw new Error("no frames");
    q(h.s, ".wsel .go").click();
    qb(h.s, ".wsel .pick button").click();
    box(one);
    one.dispatchEvent(pointer("pointerdown", { clientY: 0 }));
    one.dispatchEvent(pointer("pointermove", { clientY: 25 }));
    one.dispatchEvent(pointer("pointerup"));
    expect(h.calls().map((c) => c.data)).toEqual(
      expect.arrayContaining([
        { entity_id: "cover.tdbu_top", position: 25 },
        { entity_id: "cover.twin_top", position: 25 },
      ]),
    );
  });

  it("keep a dragged handle until the curtain reports", async () => {
    const h = await room();
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
    const roller = frames(h.s)[0];
    if (!roller) throw new Error("no frame");
    box(roller);
    roller.dispatchEvent(pointer("pointerdown", { clientY: 10 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 40 }));
    roller.dispatchEvent(pointer("pointerup"));
    h.card.windows.redraw();
    expect(q(roller, ".ghost").style.height).toBe("40%");
    roller.dispatchEvent(pointer("pointerdown", { clientY: 40 }));
    roller.dispatchEvent(pointer("pointermove", { clientY: 60 }));
    h.set({ "cover.roller": ["open", { current_position: 50 }] });
    h.card.windows.redraw();
    expect(q(roller, ".ghost").style.height).toBe("60%");
    roller.dispatchEvent(pointer("pointerup"));
    h.card.windows.redraw();
    expect(q(roller, ".ghost").style.height).toBe("50%");
  });

  it("read nothing of curtains without Home Assistant", async () => {
    const h = await room();
    const host = document.createElement("div");
    h.card._hass = undefined;
    const [roller, , pane] = h.card.covers.items;
    if (!roller || !pane) throw new Error("no covers");
    h.card.covers.winControls(host, [
      ...h.card.covers.items.slice(0, 3),
      noEntity(roller),
      noEntity(pane),
    ]);
    h.card.windows.redraw();
    expect([...host.querySelectorAll(".wn")].map((l) => l.textContent)).toEqual([
      "Cover.rollerUnavailable",
      "Cover.tdbu_topUnavailable",
      "cover.paneUnavailable",
      "Unavailable",
      "Unavailable",
    ]);
    expect(
      [...host.querySelectorAll<HTMLButtonElement>(".row button")].every((b) => b.disabled),
    ).toBe(true);
    // nor is one dragged
    q(host, ".frame:not(.wpane)").dispatchEvent(pointer("pointerdown"));
    expect(host.querySelector(".dragging")).toBeNull();
  });
});
