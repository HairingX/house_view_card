import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { HouseView } from "../../src/ui/card.ts";
import type { Room } from "../../src/ui/types.ts";
import { settle } from "../fixtures/card.ts";
import { CONFIG, REGISTRIES, STATES, mountRooms } from "../fixtures/rooms.ts";

/** Home Assistant's state icon: it draws the state object it is given. */
class FakeStateIcon extends HTMLElement {
  hass: unknown = undefined;
  stateObj: unknown = undefined;
}

beforeAll(() => {
  customElements.define("ha-state-icon", FakeStateIcon);
});

const room = (card: HouseView, id: string): Room => {
  const r = card.rooms.list?.find((x) => x.id === id);
  if (!r) throw new Error(`no room ${id}`);
  return r;
};

const panel = (card: HouseView): HTMLElement => {
  const p = card.rooms.panel.el;
  if (!p) throw new Error("no panel");
  return p;
};

const q = <E extends Element = HTMLElement>(
  el: ParentNode,
  sel: string,
  type?: abstract new () => E,
): E => {
  const e = el.querySelector<E>(sel);
  if (!e || (type && !(e instanceof type))) throw new Error(`no ${sel}`);
  return e;
};

let reduced = false;

beforeEach(() => {
  reduced = false;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: reduced })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.textContent = "";
});

/** Ten scenes in the kitchen, the last used first. */
const SCENES = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [
    `scene.s${String(i)}`,
    [`2026-01-0${String(i)}T10:00:00Z`, { friendly_name: `Kitchen Mood ${String(i)}` }] as const,
  ]),
);
const SCENE_ENTITIES = Object.fromEntries(
  Object.keys(SCENES).map((id) => [id, { entity_id: id, area_id: "kitchen" }]),
);

describe("a room's panel", () => {
  it("names the room, lists what the picture does not show with its state, and the room's scenes", async () => {
    const { card, hass } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    const p = panel(card);
    expect(q(p, ".rn").textContent).toBe("Kitchen");
    expect([...p.querySelectorAll("h4")].map((h) => h.textContent)).toEqual([
      "Scenes",
      "Not on the picture",
    ]);
    const rows = [...p.querySelectorAll(".rrow")];
    const names = rows.map((r) => q(r, ".rt span").textContent);
    expect(names).toContain("Fridge");
    const fridge = rows[names.indexOf("Fridge")];
    if (!fridge) throw new Error("no fridge");
    expect(q(fridge, ".ri").classList.contains("on")).toBe(true);
    expect(q(fridge, ".rt small").textContent).toBe("on");
    expect(q<FakeStateIcon>(fridge, "ha-state-icon").stateObj).toBe(hass().states["switch.fridge"]);
    expect(p.querySelector(".hint")).toBeNull();
    // a scene's tap runs it; a script counts as one
    const scenes = [...p.querySelectorAll<HTMLButtonElement>(".rsc button")];
    expect(scenes.map((b) => b.textContent)).toEqual(["Coffee", "Dinner"]);
    scenes[1]?.click();
    expect(hass().calls).toContainEqual({
      domain: "scene",
      service: "turn_on",
      data: { entity_id: "scene.dinner" },
    });
  });

  it("opens Home Assistant's own window from a row's name", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    const seen: unknown[] = [];
    card.addEventListener("hass-more-info", (e) => seen.push((e as CustomEvent).detail));
    q(panel(card), ".rrow .rt").click();
    expect(seen).toHaveLength(1);
  });

  it("shows a state as Home Assistant words it", async () => {
    const { card, give } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    give({ "switch.fridge": "unavailable" });
    const h = card._hass;
    if (!h) throw new Error("no hass");
    card.hass = { ...h, states: { ...h.states }, formatEntityState: (s) => `${s.state}!` };
    const rows = [...panel(card).querySelectorAll(".rrow")];
    const fridge = rows.find((r) => q(r, ".rt span").textContent === "Fridge");
    if (!fridge) throw new Error("no fridge");
    expect(q(fridge, ".rt small").textContent).toBe("unavailable!");
    expect(q(fridge, ".ri").classList.contains("unavailable")).toBe(true);
  });

  it("shows a row whose entity has no state as unavailable", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    vi.spyOn(card.rooms.panel, "things").mockReturnValue({
      scenes: [],
      list: [{ id: "switch.gone", n: 1, name: "Gone" }],
      name: "Kitchen",
    });
    card.rooms.panel.render();
    const row = q(panel(card), ".rrow");
    expect(q(row, ".rt small").textContent).toBe("unavailable");
    expect(q(row, ".ri").classList.contains("unavailable")).toBe(true);
    expect(q(row, ".ri").classList.contains("on")).toBe(false);
  });

  it("asks for the room's area where it names none, and lists nothing then", async () => {
    const { card } = await mountRooms({ ...CONFIG, rooms: [{ id: "kitchen" }] });
    card.rooms.open(room(card, "kitchen"), true);
    const p = panel(card);
    expect(q(p, ".hint").textContent).toContain("Add area:");
    expect(p.querySelector("h4")).toBeNull();
  });

  it("shows eight scenes, the last used first, and all of them in a window to search", async () => {
    const { card, hass } = await mountRooms(
      undefined,
      { ...STATES, ...SCENES },
      { ...REGISTRIES, entities: { ...REGISTRIES.entities, ...SCENE_ENTITIES } },
    );
    card.rooms.open(room(card, "kitchen"), true);
    const bs = [...panel(card).querySelectorAll<HTMLButtonElement>(".rsc button")];
    expect(bs).toHaveLength(9);
    expect(bs[0]?.textContent).toBe("Mood 9");
    const all = bs[8];
    expect(all?.className).toBe("all");
    expect(all?.textContent).toBe("All scenes (12)");
    all?.click();
    const sheet = card.windows.el;
    if (!sheet) throw new Error("no window");
    expect(sheet.textContent).toContain("Scenes · Kitchen");
    const list = [...sheet.querySelectorAll<HTMLButtonElement>(".scl button")];
    expect(list.map((b) => b.textContent)).toEqual([
      "Coffee",
      "Dinner",
      ...Array.from({ length: 10 }, (_, i) => `Mood ${String(i)}`),
    ]);
    const search = q<HTMLInputElement>(sheet, ".scq");
    search.value = " MOOD 1";
    search.dispatchEvent(new Event("input"));
    expect(list.filter((b) => !b.hidden).map((b) => b.textContent)).toEqual(["Mood 1"]);
    search.value = "";
    search.dispatchEvent(new Event("input"));
    expect(list.every((b) => !b.hidden)).toBe(true);
    list[2]?.click();
    expect(hass().calls).toContainEqual({
      domain: "scene",
      service: "turn_on",
      data: { entity_id: "scene.s0" },
    });
  });

  it("is drawn again only when what it lists changes", async () => {
    const { card, give } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    const body = q(panel(card), ".rb");
    const first = body.firstElementChild;
    give({ "switch.fridge": "off" });
    expect(body.firstElementChild).toBe(first);
  });

  it("keeps its state lines up to date where its heading and list are gone", async () => {
    const { card, give } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    const p = panel(card);
    const small = q(p, ".rrow .rt small");
    q(p, ".rn").remove();
    q(p, ".rb").remove();
    q(p, ".rall button").click();
    give({
      "switch.fridge": "off",
      "light.ceiling": "off",
      "sensor.fridge_temp": "5",
      "media_player.radio": "off",
      "fan.hood": "on",
    });
    expect(small.isConnected).toBe(false);
    expect(p.querySelector(".rrow")).toBeNull();
  });

  it("scrolls its warnings with its list, and stays at its start or its end as they change", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    const box = q(panel(card), ".rscroll");
    expect([...box.children].map((e) => e.className)).toEqual(["rwarn", "rb"]);
    Object.defineProperty(box, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(box, "scrollHeight", {
      configurable: true,
      get: () => 500 + 50 * box.querySelectorAll(".rwarn button").length,
    });
    const warning = {
      rank: 1,
      crit: false,
      icon: "mdi:alert",
      text: "Fridge warm",
      id: "switch.fridge",
    };
    card.warnings.room([warning]);
    expect(box.scrollTop).toBe(0);
    box.scrollTop = 350;
    card.warnings.room([warning, { ...warning, text: "Fridge open" }]);
    expect(box.scrollTop).toBe(400);
  });

  it("lists nothing before Home Assistant has answered", async () => {
    const { card } = await mountRooms();
    const kitchen = room(card, "kitchen");
    card._hass = undefined;
    card.rooms.open(kitchen, true);
    expect(q(panel(card), ".rb").textContent).toBe("");
  });
});

describe("Simple and All in a room's panel", () => {
  const EXTRA = {
    ...CONFIG,
    tabs: [
      {
        id: "lights",
        name: "Lights",
        items: [
          { type: "light", entity: "light.ceiling", at: [0.3, 0.3] },
          { type: "light", entity: "fan.hood", at: [0.35, 0.35], room_extra: true },
          { type: "light", entity: "light.hall", at: [0.7, 0.7] },
          { type: "light", entity: "light.hall2", at: [0.75, 0.75], room_extra: true },
        ],
      },
    ],
  };

  it.each([
    ["with a picture of its own", "kitchen", "fan.hood"],
    ["zoomed into the plan", "hall", "light.hall2"],
  ])("show the room's extras with All, and hide them with Simple: %s", async (_, id, extra) => {
    const { card } = await mountRooms(EXTRA);
    card.rooms.open(room(card, id), true);
    const ra = q(panel(card), ".rall");
    expect(ra.hidden).toBe(false);
    const [simple, all] = [...ra.querySelectorAll("button")];
    const mk = card._els.find(({ el }) => el._hv?.entity === extra)?.el;
    expect(simple?.classList.contains("cur")).toBe(true);
    expect(mk?.classList.contains("vis")).toBe(false);
    all?.click();
    expect(card.rooms.showAll).toBe(true);
    expect(all?.classList.contains("cur")).toBe(true);
    expect(simple?.classList.contains("cur")).toBe(false);
    expect(mk?.classList.contains("vis")).toBe(true);
    simple?.click();
    expect(card.rooms.showAll).toBe(false);
    expect(mk?.classList.contains("vis")).toBe(false);
  });

  it("are hidden where the room has no extras", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    expect(q(panel(card), ".rall").hidden).toBe(true);
  });
});

describe("hiding a room's panel", () => {
  it("slides it out, keeps that for the next room, and shows it again from its button", async () => {
    const { card } = await mountRooms();
    vi.useFakeTimers();
    card.rooms.open(room(card, "kitchen"), true);
    const p = panel(card);
    q(p, ".rtog").click();
    expect(card.rooms.panel.el).toBeNull();
    expect(p.classList.contains("out")).toBe(true);
    vi.advanceTimersByTime(460);
    expect(p.isConnected).toBe(false);
    expect(localStorage.getItem("house-view-card.room_panel")).toBe("closed");
    const show = card.rooms.panel.opener;
    if (!show) throw new Error("no button");
    expect(show.getAttribute("aria-expanded")).toBe("false");
    expect(card.shadowRoot?.activeElement).toBe(show);
    card.rooms.close();
    vi.advanceTimersByTime(460);
    card.rooms.open(room(card, "hall"), true);
    expect(card.rooms.panel.el).toBeNull();
    const again = card.rooms.panel.opener;
    again?.click();
    expect(again?.isConnected).toBe(false);
    expect(localStorage.getItem("house-view-card.room_panel")).toBe("open");
    expect(card.shadowRoot?.activeElement).toBe(q(panel(card), ".rtog"));
  });

  it("removes it at once where the screen asks for less motion", async () => {
    const { card } = await mountRooms();
    reduced = true;
    card.rooms.open(room(card, "kitchen"), true);
    const p = panel(card);
    card.rooms.panel.toggle(false);
    expect(p.isConnected).toBe(false);
  });

  it("starts closed where the card says so", async () => {
    const { card } = await mountRooms({ ...CONFIG, ui: { room_panel: "closed" } });
    card.rooms.open(room(card, "kitchen"), true);
    expect(card.rooms.panel.el).toBeNull();
    expect(card.rooms.panel.opener?.className).toBe("rshow");
  });

  it("does nothing while no room is open", async () => {
    const { card } = await mountRooms();
    card.rooms.panel.toggle(false);
    expect(localStorage.getItem("house-view-card.room_panel")).toBeNull();
    await settle();
  });
});
