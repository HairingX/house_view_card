import { afterEach, describe, expect, it, vi } from "vitest";
import { MANIFEST, mount, serve, settle } from "../fixtures/card.ts";
import { entity, fakeHass } from "../fixtures/hass.ts";
import { HouseView } from "../../src/ui/card.ts";
import { HouseViewCard } from "../../src/ui/host.ts";
import { DEFAULT_ICONS } from "../../src/config/icons.ts";
import { ScreenFit } from "../../src/ui/fit.ts";
import type { EntityItem, LightItem } from "../../src/config/card.ts";
import { CONFIG, mountRooms } from "../fixtures/rooms.ts";
import type { RoomChip, StateIcon } from "../../src/ui/types.ts";
import { controlActions } from "../../src/model/controls.ts";
import { yaml } from "../../src/core/values.ts";

/** One tab with nothing on it: a configuration needs a tab. */
const ONE = [{ id: "a", name: "A", items: [] }];

/** A room's chip that shows the last scene run. */
const CHIP: RoomChip = {
  type: "cover_room",
  id: "r",
  name: "R",
  tab: "",
  climate: [],
  temperature: [],
  humidity: [],
  floor: [],
  co2: [],
  sensors: [],
  automation: [],
  bins: [],
  scenes: ["scene.a"],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** The card given this configuration and files, put on the page with Home Assistant, and loaded. */
async function loaded(
  config: Record<string, unknown>,
  files: Record<string, unknown>,
): Promise<HouseViewCard> {
  serve(files);
  const card = new HouseViewCard();
  card.setConfig(config);
  document.body.append(card);
  card.hass = fakeHass();
  await settle();
  return card;
}

const errorOf = (card: HouseViewCard): string | undefined =>
  card.shadowRoot?.querySelector("ha-card div")?.textContent ?? undefined;

/** Whether the card's house is built. */
const builtOf = (card: HouseViewCard): boolean =>
  !!card.house?.shadowRoot?.querySelector("ha-card");

/** A pointer event, composed so that it reaches the card's own listeners. */
const pointer = (type: string): PointerEvent =>
  new PointerEvent(type, { bubbles: true, composed: true, cancelable: true });

/** The house of a card put on the page without Home Assistant, and loaded. */
async function builtAlone(config: Record<string, unknown>): Promise<HouseViewCard> {
  serve({ "/local/m.json": MANIFEST });
  const card = new HouseViewCard();
  card.setConfig({ ...config, background: { manifest: "/local/m.json" } });
  document.body.append(card);
  await settle();
  return card;
}

/** The picture of the house by day, faded in over the night's. */
function dayImage(card: HouseView): HTMLElement {
  const img = card.shadowRoot?.getElementById("dayimg");
  if (!img) throw new Error("no day picture");
  return img;
}

/** The house a card shows. */
const houseOf = (card: HouseViewCard): HouseView => {
  const house = card.house;
  if (!house) throw new Error("no house");
  return house;
};

describe("loading the configuration", () => {
  it("refuses a configuration that names neither a file nor tabs", () => {
    expect(() => {
      new HouseViewCard().setConfig({});
    }).toThrow("Add config:");
  });

  it("refuses a configuration file that is no path", () => {
    expect(() => {
      new HouseViewCard().setConfig({ config: 3 });
    }).toThrow("config: must be the path of a YAML file");
  });

  it("refuses tabs that are no list", () => {
    expect(() => {
      new HouseViewCard().setConfig({ tabs: { id: "a" } });
    }).toThrow("tabs: must be a list");
  });

  it("shows the address and status of a configuration file that cannot be fetched", async () => {
    const card = await loaded({ config: "/local/house.yaml" }, {});
    expect(errorOf(card)).toBe("house-view-card: /local/house.yaml: HTTP 404");
    expect(card.house).toBeUndefined();
  });

  it("shows the first line of a YAML error in the configuration file", async () => {
    const card = await loaded({ config: "/local/house.yaml" }, { "/local/house.yaml": "a: [\n" });
    expect(errorOf(card)).toMatch(/^house-view-card: \/local\/house\.yaml: \S/);
    expect(errorOf(card)).not.toContain("\n");
  });

  it("reads a configuration file that is no mapping as empty, and asks for the manifest", async () => {
    const card = await loaded(
      { config: "/local/house.yaml", tabs: ONE },
      { "/local/house.yaml": "- a\n" },
    );
    expect(errorOf(card)).toBe("house-view-card: background.manifest is required");
  });

  it("shows the address and status of a manifest that cannot be fetched", async () => {
    const card = await loaded({ tabs: ONE, background: { manifest: "/local/gone.json" } }, {});
    expect(errorOf(card)).toBe("house-view-card: /local/gone.json: HTTP 404");
  });

  it("shows what was thrown when it is no error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        const thrown: unknown = "down";
        throw thrown;
      }),
    );
    const card = new HouseViewCard();
    card.setConfig({ tabs: ONE, background: { manifest: "/local/m.json" } });
    document.body.append(card);
    await settle();
    expect(errorOf(card)).toBe("house-view-card: down");
  });

  it("adds the card's ui options to the file's, and keeps the rest of the file", async () => {
    const card = await loaded(
      { config: "/local/house.yaml", ui: { fit: false } },
      {
        "/local/house.yaml":
          "background:\n  manifest: /local/m.json\nui:\n  height: 300px\ntabs:\n  - id: a\n    name: A\n",
        "/local/m.json": MANIFEST,
      },
    );
    const house = houseOf(card);
    expect(house._config.ui.fit).toBe(false);
    expect(house._config.ui.height).toBe("300px");
    expect(house._config.tabs.map((t) => t.id)).toEqual(["a"]);
    expect(house.shadowRoot?.getElementById("night")?.getAttribute("src")).toMatch(/^\/local\//);
  });

  it("takes the card's ui options alone when the file has none", async () => {
    const card = await loaded(
      { config: "/local/house.yaml", tabs: ONE, ui: { fit: false } },
      {
        "/local/house.yaml": "background:\n  manifest: /local/m.json\n",
        "/local/m.json": MANIFEST,
      },
    );
    expect(houseOf(card)._config.ui.fit).toBe(false);
  });

  it("reads a flat plan's size from its picture when the manifest gives none", async () => {
    const srcs: string[] = [];
    class Picture {
      naturalWidth = 800;
      naturalHeight = 400;
      set src(v: string) {
        srcs.push(v);
      }
      decode(): Promise<void> {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("Image", Picture);
    const { card } = await mount({ tabs: ONE }, {}, { format: 1, day: "plan.png" });
    expect(card._m.width).toBe(800);
    expect(card._m.height).toBe(400);
    expect(srcs).toEqual(["/local/plan.png"]);
  });

  it("fetches a configuration that failed once, however often Home Assistant updates", async () => {
    const card = await loaded({ config: "/local/house.yaml" }, {});
    card.hass = fakeHass();
    card.hass = fakeHass();
    await settle();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);
    expect(errorOf(card)).toBe("house-view-card: /local/house.yaml: HTTP 404");
  });

  it("tries a load that failed again until it loads, and not while it is off the page", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      serve({});
      const card = new HouseViewCard();
      card.setConfig({ tabs: ONE, background: { manifest: "/local/m.json" } });
      document.body.append(card);
      await vi.advanceTimersByTimeAsync(100);
      const asked = (): number => vi.mocked(globalThis.fetch).mock.calls.length;
      expect(asked()).toBe(1);
      expect(errorOf(card)).toContain("/local/m.json");
      await vi.advanceTimersByTimeAsync(15000);
      expect(asked()).toBe(2);
      card.remove();
      await vi.advanceTimersByTimeAsync(60000);
      expect(asked()).toBe(2);
      // back on the page: at once; taken off again before the answer, it waits until it is back
      document.body.append(card);
      expect(asked()).toBe(3);
      card.remove();
      await vi.advanceTimersByTimeAsync(60000);
      expect(asked()).toBe(3);
      serve({ "/local/m.json": MANIFEST });
      document.body.append(card);
      await vi.advanceTimersByTimeAsync(100);
      expect(errorOf(card)).toBeUndefined();
      expect(builtOf(card)).toBe(true);
      await vi.advanceTimersByTimeAsync(60000);
      expect(asked()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("loads a configuration before Home Assistant is there, and only once", async () => {
    serve({ "/local/m.json": MANIFEST });
    const card = new HouseViewCard();
    card.setConfig({ tabs: ONE, background: { manifest: "/local/m.json" } });
    document.body.append(card);
    await settle();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);
    expect(builtOf(card)).toBe(true);
    expect(houseOf(card)._hass).toBeUndefined();
    const h = fakeHass();
    card.hass = h;
    expect(houseOf(card)._hass).toBe(h);
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);
  });

  it("starts the house with Home Assistant when it is there before the house loads", async () => {
    const card = await loaded(
      { tabs: ONE, background: { manifest: "/local/m.json" } },
      { "/local/m.json": MANIFEST },
    );
    expect(houseOf(card)._hass).toBeDefined();
  });

  it("loads a new configuration given after a load failed", async () => {
    const card = await loaded({ tabs: ONE, background: { manifest: "/local/gone.json" } }, {});
    serve({ "/local/m.json": MANIFEST });
    card.setConfig({ tabs: ONE, background: { manifest: "/local/m.json" } });
    await settle();
    expect(errorOf(card)).toBeUndefined();
    expect(builtOf(card)).toBe(true);
  });

  it("loads a configuration given while a load is under way, once that load ends", async () => {
    serve({ "/local/m.json": MANIFEST });
    const card = new HouseViewCard();
    card.setConfig({ tabs: ONE, background: { manifest: "/local/gone.json" } });
    card.setConfig({ tabs: ONE, background: { manifest: "/local/m.json" } });
    document.body.append(card);
    await settle();
    expect(errorOf(card)).toBeUndefined();
    expect(builtOf(card)).toBe(true);
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2);
  });

  it("waits for a configuration before loading", async () => {
    serve({});
    const card = new HouseViewCard();
    card.hass = fakeHass();
    document.body.append(card);
    await settle();
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
    expect(errorOf(card)).toBeUndefined();
    expect(card.house).toBeUndefined();
  });

  it("keeps its house when given a configuration that says the same", async () => {
    const config = { tabs: ONE, background: { manifest: "/local/m.json" } };
    const card = await loaded(config, { "/local/m.json": MANIFEST });
    const house = card.house;
    card.setConfig(structuredClone(config));
    await settle();
    expect(card.house).toBe(house);
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);
  });

  it("shows a new house for a new configuration, and takes the old one down", async () => {
    const card = await loaded(
      { tabs: ONE, background: { manifest: "/local/m.json" } },
      { "/local/m.json": MANIFEST },
    );
    const old = houseOf(card);
    const pop = vi.spyOn(old.address, "onPop");
    card.setConfig({
      tabs: [{ id: "b", name: "B", items: [] }],
      background: { manifest: "/local/m.json" },
    });
    await settle();
    const now = houseOf(card);
    expect(now).not.toBe(old);
    expect(now._config.tabs.map((t) => t.id)).toEqual(["b"]);
    expect(now.isConnected).toBe(true);
    expect(old.isConnected).toBe(false);
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(pop).not.toHaveBeenCalled();
  });

  it("draws its house anew when Home Assistant's language changes, and only then", async () => {
    const card = await loaded(
      { tabs: ONE, background: { manifest: "/local/m.json" } },
      { "/local/m.json": MANIFEST },
    );
    const old = houseOf(card);
    card.hass = { ...fakeHass(), language: "da" };
    await settle();
    const now = houseOf(card);
    expect(now).not.toBe(old);
    expect(now.isConnected).toBe(true);
    expect(old.isConnected).toBe(false);
    card.hass = { ...fakeHass(), language: "da" };
    await settle();
    expect(houseOf(card)).toBe(now);
  });

  it("leaves a new language to the configuration being loaded, and to an error shown", async () => {
    const card = await loaded(
      { tabs: ONE, background: { manifest: "/local/m.json" } },
      { "/local/m.json": MANIFEST },
    );
    const old = houseOf(card);
    card.setConfig({
      tabs: [{ id: "b", name: "B", items: [] }],
      background: { manifest: "/local/m.json" },
    });
    card.hass = { ...fakeHass(), language: "da" };
    expect(card.house).toBe(old);
    await settle();
    expect(houseOf(card)._config.tabs.map((t) => t.id)).toEqual(["b"]);
    const failed = await loaded({ tabs: ONE, background: { manifest: "/local/gone.json" } }, {});
    failed.hass = { ...fakeHass(), language: "en" };
    await settle();
    expect(errorOf(failed)).toContain("/local/gone.json");
  });

  it("shows each text written per language in Home Assistant's language, and switches with it", async () => {
    const card = await loaded(
      {
        tabs: [
          { id: "a", name: { en: "Curtains", da: "Gardiner", "pt-BR": "Cortinas" }, items: [] },
        ],
        windows: { w: { title: { en: "Ventilation", da: "Ventilation" } } },
        controls: [
          {
            name: { en: "Evening", da: "Aften" },
            type: "buttons",
            actions: [{ id: "x", name: { en: "Floor draft", da: "Gulvtræk" }, items: [] }],
          },
        ],
        background: { manifest: "/local/m.json" },
      },
      { "/local/m.json": MANIFEST },
    );
    const said = (): unknown[] => {
      const c = houseOf(card)._config;
      return [
        c.tabs[0]?.name,
        c.controls[0]?.name,
        yaml(controlActions(c.controls[0] ?? {})[0]).name,
      ];
    };
    expect(said()).toEqual(["Curtains", "Evening", "Floor draft"]);
    card.hass = { ...fakeHass(), language: "da" };
    await settle();
    expect(said()).toEqual(["Gardiner", "Aften", "Gulvtræk"]);
    card.hass = { ...fakeHass(), language: "pt-BR" };
    await settle();
    expect(said()).toEqual(["Cortinas", "Evening", "Floor draft"]);
  });

  it("shows the texts in the language Home Assistant gave while the configuration loaded", async () => {
    serve({ "/local/m.json": MANIFEST });
    const card = new HouseViewCard();
    card.setConfig({
      tabs: [{ id: "a", name: { en: "Curtains", da: "Gardiner" }, items: [] }],
      background: { manifest: "/local/m.json" },
    });
    document.body.append(card);
    card.hass = { ...fakeHass(), language: "da" };
    await settle();
    expect(houseOf(card)._config.tabs[0]?.name).toBe("Gardiner");
  });

  it("asks for the whole width of the dashboard and eight rows", () => {
    const card = new HouseViewCard();
    expect(card.getCardSize()).toBe(8);
    expect(card.getGridOptions()).toEqual({ columns: "full", min_columns: 6 });
  });
});

describe("the music page", () => {
  it("asks for music: when the page is the music page", async () => {
    const card = await loaded({ page: "music", tabs: ONE }, {});
    expect(errorOf(card)).toBe("house-view-card: page: music needs music: in the configuration");
  });

  it("is made with Home Assistant when it is there, and given each new one", async () => {
    const card = await loaded(
      { page: "music", tabs: ONE, music: {}, ui: { idle: { seconds: 9 } } },
      {},
    );
    const page = card.musicPage;
    expect(page).toBeDefined();
    expect(page?.idleSec).toBe(9);
    const h = fakeHass();
    card.hass = h;
    expect(page?.hass).toBe(h);
  });

  it("is made without Home Assistant when it loads before Home Assistant is given", async () => {
    serve({});
    const card = new HouseViewCard();
    card.setConfig({ page: "music", tabs: ONE, music: {} });
    await settle();
    expect(card.musicPage).toBeDefined();
    expect(card.musicPage?._h).toBeUndefined();
  });

  it("names its stereo in Home Assistant's language, and switches with it", async () => {
    const card = await loaded(
      {
        page: "music",
        tabs: ONE,
        music: { stereo: { entity: "media_player.receiver", name: { en: "Stereo", da: "Anlæg" } } },
      },
      {},
    );
    expect(card.musicPage?.m.stereo?.name).toBe("Stereo");
    card.hass = { ...fakeHass(), language: "da" };
    await settle();
    expect(card.musicPage?.m.stereo?.name).toBe("Anlæg");
  });

  it("pauses while off the page and goes on once back, and stops for a new configuration", async () => {
    const card = await loaded({ page: "music", tabs: ONE, music: {} }, {});
    const page = card.musicPage;
    if (!page) throw new Error("no music page");
    const pause = vi.spyOn(page, "pause");
    const resume = vi.spyOn(page, "resume");
    card.remove();
    expect(pause).toHaveBeenCalledTimes(1);
    document.body.append(card);
    expect(resume).toHaveBeenCalledTimes(1);
    card.setConfig({ page: "music", tabs: ONE, music: { players: [] } });
    await settle();
    expect(pause).toHaveBeenCalledTimes(2);
    expect(card.musicPage).not.toBe(page);
  });
});

describe("the element", () => {
  it("offers a copy of the default icons", () => {
    const icons = HouseViewCard.icons;
    expect(icons).toEqual(DEFAULT_ICONS);
    expect(icons).not.toBe(HouseViewCard.icons);
  });

  it("keeps Home Assistant's updates while a finger is down, and draws them once it lifts", async () => {
    const tabs = [
      { id: "a", name: "A", items: [{ type: "light", entity: "light.a", at: [0, 0] }] },
    ];
    const { card, set } = await mount({ tabs }, { "light.a": "off" });
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const render = vi.spyOn(card, "_render");
      card._stage.dispatchEvent(pointer("pointerdown"));
      set({ "light.a": "on" });
      set({ "light.a": "on" });
      expect(render).not.toHaveBeenCalled();
      window.dispatchEvent(pointer("pointerup"));
      vi.advanceTimersByTime(60);
      expect(render).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws everything once a finger lifts when it held the first Home Assistant", async () => {
    const card = await builtAlone({ tabs: ONE });
    const house = houseOf(card);
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const render = vi.spyOn(house, "_render");
      house._stage.dispatchEvent(pointer("pointerdown"));
      card.hass = fakeHass();
      expect(render).not.toHaveBeenCalled();
      window.dispatchEvent(pointer("pointerup"));
      vi.advanceTimersByTime(60);
      expect(render).toHaveBeenCalledTimes(1);
      window.dispatchEvent(pointer("pointerup"));
      vi.advanceTimersByTime(60);
      expect(render).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("fits its height again and reads the address when put back on the page", async () => {
    const { card } = await mount({ tabs: ONE, rooms: [] });
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => {
      f(0);
      return 0;
    });
    const fit = vi.spyOn(card, "_fitHeight");
    const fromUrl = vi.spyOn(card.address, "follow");
    card._sf = new ScreenFit(card._card, 240);
    const stop = vi.spyOn(card._sf, "stop");
    card.remove();
    expect(stop).toHaveBeenCalled();
    document.body.append(card);
    expect(raf).toHaveBeenCalled();
    expect(fit).toHaveBeenCalled();
    expect(fromUrl).toHaveBeenCalledWith(true);
  });

  it("stops listening to the window's size once taken off the page", async () => {
    const on = vi.spyOn(window, "addEventListener");
    const { card } = await mount({ tabs: ONE });
    const resize = on.mock.calls.find(([type]) => type === "resize")?.[1];
    expect(resize).toBeTypeOf("function");
    const off = vi.spyOn(window, "removeEventListener");
    card.remove();
    expect(off).toHaveBeenCalledWith("resize", resize, false);
  });

  it("draws what Home Assistant gives once built, when none was given before", async () => {
    const card = await builtAlone({ tabs: ONE });
    const render = vi.spyOn(houseOf(card), "_render");
    card.hass = fakeHass();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("takes nothing down that it never set up", () => {
    const card = new HouseView();
    document.body.append(card);
    const off = vi.spyOn(window, "removeEventListener");
    card.remove();
    expect(off).not.toHaveBeenCalledWith("resize", expect.anything());
  });
});

describe("what it watches", () => {
  it("draws again when a watched entity changes, and not for another", async () => {
    const { card } = await mount(
      {
        tabs: [
          { id: "a", name: "A", items: [{ type: "light", entity: "light.a", at: [0.5, 0.5] }] },
        ],
      },
      { "light.a": "off", "sensor.other": "1" },
    );
    const render = vi.spyOn(card, "_render");
    const warn = vi.spyOn(card.warnings, "render");
    // Home Assistant keeps the state object of every entity that did not change.
    const give = (id: string, state: string): void => {
      const h = card._hass;
      if (!h) throw new Error("no hass");
      card.hass = { ...h, states: { ...h.states, [id]: entity(id, state) } };
    };
    give("sensor.other", "2");
    expect(render).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    give("light.a", "on");
    expect(render).toHaveBeenCalled();
  });

  it("redraws the room's panel and an open window on any other change", async () => {
    const { card } = await mount({ tabs: ONE });
    const panel = vi.spyOn(card.rooms.panel, "render").mockImplementation(() => undefined);
    const sheet = vi.spyOn(card.windows, "redraw");
    card.rooms.current = { id: "x" } as unknown as NonNullable<HouseView["rooms"]["current"]>;
    const h = card._hass;
    if (!h) throw new Error("no hass");
    card.hass = { ...h, states: { ...h.states } };
    expect(panel).toHaveBeenCalled();
    expect(sheet).toHaveBeenCalled();
    card.rooms.current = null;
  });

  it("does nothing when the same Home Assistant is given again", async () => {
    const { card } = await mount({ tabs: ONE });
    const warn = vi.spyOn(card.warnings, "render");
    const h = card._hass;
    if (!h) throw new Error("no hass");
    card.hass = h;
    expect(warn).not.toHaveBeenCalled();
  });

  it("watches the music players again when Home Assistant's entities change", async () => {
    const { card } = await mount({ tabs: ONE, music: { rooms: ["media_player.made_up"] } });
    expect(card._ids).toContain("media_player.made_up");
    const render = vi.spyOn(card, "_render");
    const h = fakeHass({}, { entities: {} });
    card.hass = h;
    expect(render).toHaveBeenCalledTimes(1);
    card.hass = { ...h, states: { ...h.states } };
    expect(render).toHaveBeenCalledTimes(1);
    expect(card._ids).toContain("media_player.made_up");
  });

  it("watches no players found in Home Assistant until Home Assistant is there", async () => {
    const card = await builtAlone({ tabs: ONE, music: { rooms: ["media_player.made_up"] } });
    const house = houseOf(card);
    expect(house._ids).not.toContain("media_player.made_up");
    card.hass = fakeHass({}, { entities: {} });
    card.hass = fakeHass({}, { entities: {} });
    expect(house._ids).toContain("media_player.made_up");
  });

  it("draws again when the last scene a room chip shows changes", async () => {
    const { card } = await mount({ tabs: ONE });
    card.covers.chips = [CHIP];
    const render = vi.spyOn(card, "_render");
    const a = fakeHass({ "scene.a": "2026-01-01T00:00:00Z" });
    card.hass = a;
    render.mockClear();
    card.hass = { ...a, states: { ...a.states } };
    expect(render).not.toHaveBeenCalled();
    card.hass = fakeHass({ "scene.a": "2026-01-02T00:00:00Z" });
    expect(render).toHaveBeenCalled();
  });

  it("looks for the scenes a room chip shows once a minute", async () => {
    const { card } = await mount({ tabs: ONE });
    card.covers.chips = [CHIP];
    const scenes = vi.spyOn(card.covers, "scenes");
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const h = fakeHass();
    const again = (): void => {
      card.hass = { ...h, states: { ...h.states } };
    };
    again();
    expect(scenes).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_030_000);
    again();
    expect(scenes).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_070_000);
    again();
    expect(scenes).toHaveBeenCalledTimes(2);
  });
});

describe("its helpers", () => {
  it("addresses a picture of the pack by its revision, 1 without one", async () => {
    const { card } = await mount({ tabs: ONE }, {}, { ...MANIFEST, revision: 7 });
    expect(card._img("a.png")).toBe("/local/a.png?v=7");
    card._m = { ...card._m, revision: undefined };
    expect(card._img("a.png")).toBe("/local/a.png?v=1");
  });

  it("turns a direction into an angle on screen by north, by the projection, or north up", async () => {
    const { card } = await mount({ tabs: ONE });
    card._m = { ...card._m, north: 90 };
    expect(card._screenAngle([0, 1])).toBeCloseTo(0);
    card._m = { ...card._m, north: undefined, projection: { ux: 0, uy: 1, vx: 1, vy: 0 } };
    expect(card._screenAngle([1, 0])).toBeCloseTo(Math.PI / 2);
    card._m = { ...card._m, projection: undefined };
    expect(card._screenAngle([])).toBe(0);
    expect(card._screenAngle([0, 1])).toBeCloseTo(-Math.PI / 2);
  });

  it("reads states, numbers and their words", async () => {
    const { card } = await mount(
      { tabs: ONE },
      {
        "sensor.t": ["21.5", { unit_of_measurement: "°C" }],
        "sensor.n": "3",
        "sensor.x": "unknown",
        "sensor.w": "abc",
      },
    );
    expect(card._st(null)).toBeUndefined();
    expect(card._st("sensor.n")?.state).toBe("3");
    expect(card._num("sensor.n")).toBe(3);
    expect(card._num("sensor.w")).toBeNaN();
    expect(card._fmt("sensor.t")).toBe("21.5 °C");
    expect(card._fmt("sensor.n")).toBe("3");
    expect(card._fmt("sensor.x")).toBe("");
    expect(card._fmt("sensor.gone")).toBe("");
    expect(card._fmt("sensor.t", "–")).toBe("21.5 °C");
    expect(card._fmt("sensor.n", "–")).toBe("3");
    expect(card._fmt("sensor.x", "–")).toBe("–");
    card._hass = fakeHass({ "sensor.n": "3" }, { formatEntityState: (s) => `#${s.state}` });
    expect(card._fmt("sensor.n")).toBe("#3");
    expect(card._fmt("sensor.n", "–")).toBe("#3");
    card._hass = fakeHass({ "sensor.n": ["3", { unit_of_measurement: "" }] });
    expect(card._fmt("sensor.n")).toBe("3");
    card._hass = undefined;
    expect(card._st("sensor.n")).toBeUndefined();
    expect(card._fmt("sensor.n")).toBe("");
    expect(card._fmt("sensor.n", "–")).toBe("–");
  });

  it("keeps a preference, and goes on when storage refuses", () => {
    const card = new HouseView();
    expect(card._pref("k", "v")).toBe("v");
    expect(card._pref("k")).toBe("v");
    expect(localStorage.getItem("house-view-card.k")).toBe("v");
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("private");
      },
    });
    expect(card._pref("k")).toBeUndefined();
  });

  it("calls a service, and nothing without Home Assistant", async () => {
    const m = await mount({ tabs: ONE });
    m.card._svc("light", "toggle", { entity_id: "light.a" });
    expect(m.hass.calls).toEqual([
      { domain: "light", service: "toggle", data: { entity_id: "light.a" } },
    ]);
    m.card._hass = undefined;
    m.card._svc("light", "toggle");
    expect(m.hass.calls).toHaveLength(1);
  });

  it("draws nothing before the house is built", () => {
    const card = new HouseView();
    card.hass = fakeHass();
    expect(() => {
      card._render();
    }).not.toThrow();
  });
});

describe("drawing the house", () => {
  const LAYERS = {
    ...MANIFEST,
    background: { night: "#101010", day: "#808080" },
    lights: [
      { entity: "light.neutral", image: "n.png", neutral: true, gain: 0.5 },
      { entity: "light.warm", image: ["w1.png", "w2.png"] },
    ],
  };

  it("lights each layer by its light, tinted by its colour when neutral", async () => {
    const { card, set } = await mount(
      { tabs: ONE },
      {
        "light.neutral": ["on", { rgb_color: [255, 0, 0], brightness: 255 }],
        "light.warm": ["off"],
      },
      LAYERS,
    );
    const [neutral, warm] = card._glows ?? [];
    const n = neutral?.parts[0];
    expect(n?.img.style.opacity).toBe("0.5");
    expect(n?.img.classList.contains("lit")).toBe(true);
    expect(n?.img.style.filter).toBe("url(#t0_0) brightness(1.60)");
    expect(n?.cm?.getAttribute("values")).toMatch(/^0\.3 0\.59 0\.11 0 0 0 0 0 0 0 0 0 0 0 0/);
    expect(warm?.parts.map((p) => p.img.style.opacity)).toEqual(["0", "0"]);
    expect(warm?.parts[0]?.fid).toBeNull();
    set({ "light.neutral": ["on"], "light.warm": ["on", { brightness: 64 }] });
    expect(n?.cm?.getAttribute("values")).toMatch(/^0\.3 0\.59 0\.11 0 0 0\.219/);
    expect(Number(warm?.parts[0]?.img.style.opacity)).toBeLessThan(1);
  });

  it("dims the house and its layers at night, and colours the card's background", async () => {
    const { card } = await mount(
      { tabs: ONE, background: { manifest: "/local/m.json", night: "input_boolean.night" } },
      { "input_boolean.night": "on", "light.warm": "on" },
      LAYERS,
    );
    expect(dayImage(card).style.opacity).toBe("0");
    expect(card._card.style.backgroundColor).toBe("rgb(16, 16, 16)");
    expect(card._glows?.[1]?.parts[0]?.img.style.filter).toBe("");
  });

  it("gives a light on a flat plan a soft glow in its colour", async () => {
    const { card, set } = await mount(
      {
        tabs: [
          {
            id: "a",
            name: "A",
            items: [
              { type: "light", entity: "light.a", at: [0.2, 0.2], gain: 0.5 },
              { type: "light", entity: "light.b", at: [0.4, 0.2] },
            ],
          },
        ],
      },
      { "light.a": ["on", { rgb_color: [1, 2, 3], brightness: 255 }], "light.b": "off" },
    );
    const [a, b] = card.shadowRoot?.querySelectorAll<HTMLElement>(".glow") ?? [];
    expect(a?.style.getPropertyValue("--gc")).toBe("1,2,3");
    expect(a?.style.opacity).toBe("0.5");
    expect(b?.style.getPropertyValue("--gc")).toBe("255,196,128");
    expect(b?.style.opacity).toBe("0");
    set({ "light.b": "on" });
    expect(b?.style.opacity).toBe("0.9");
  });

  it("marks a light by its state, its colour, and only when wrong if asked", async () => {
    const { card, set } = await mount(
      {
        tabs: [
          {
            id: "a",
            name: "A",
            items: [
              { type: "light", entity: "light.a", at: [0.2, 0.2], show: "problem", name: "Lamp" },
              { type: "light", entity: "light.neutral", at: [0.4, 0.2] },
              { type: "light", entity: "light.warm", at: [0.6, 0.2] },
              { type: "light", entity: "light.gone", at: [0.8, 0.2] },
            ],
          },
        ],
      },
      {
        "light.a": ["on", { rgb_color: [9, 8, 7] }],
        "light.neutral": ["on", { rgb_color: [1, 2, 3] }],
        "light.warm": ["on", { rgb_color: [4, 5, 6], friendly_name: "Warm" }],
      },
      LAYERS,
    );
    const [a, neutral, warm, gone] = card.markers.lights;
    expect(a?.b.classList.contains("quietok")).toBe(true);
    expect(a?.b.title).toBe("Lamp");
    expect(a?.b.getAttribute("aria-pressed")).toBe("true");
    expect(a?.b.style.getPropertyValue("--tint")).toBe("rgb(9,8,7)");
    expect(neutral?.b.style.getPropertyValue("--tint")).toBe("rgb(1,2,3)");
    expect(warm?.b.style.getPropertyValue("--tint")).toBe("#f2b45c");
    expect(warm?.b.title).toBe("Warm");
    expect(gone?.b.classList.contains("unavailable")).toBe(true);
    expect(gone?.b.title).toBe("light.gone");
    set({ "light.a": "unavailable" });
    expect(a?.b.classList.contains("quietok")).toBe(false);
    expect(a?.b.classList.contains("unavailable")).toBe(true);
  });

  it("gives a light's and an entity's own state icon Home Assistant and its state", async () => {
    const { card } = await mount({ tabs: ONE }, { "light.a": "on", "switch.b": "on" });
    const si: StateIcon = document.createElement("span");
    const b = document.createElement("button");
    card.markers.lights = [
      {
        it: { type: "light", entity: "light.a", at: [0, 0] } as unknown as LightItem,
        b,
        si,
        layer: undefined,
      },
    ];
    card.markers.entities = [
      {
        it: { type: "entity", entity: "switch.b", at: [0, 0] } as unknown as EntityItem,
        b: document.createElement("button"),
        si,
        lb: document.createElement("span"),
      },
    ];
    card._render();
    expect(si.hass).toBe(card._hass);
    expect(si.stateObj).toBe(card._hass?.states["switch.b"]);
  });

  it("labels an entity with its value, and only when wrong if asked", async () => {
    const { card, set } = await mount(
      {
        tabs: [
          {
            id: "a",
            name: "A",
            items: [
              {
                type: "entity",
                entity: "sensor.t",
                at: [0.2, 0.2],
                display: "state",
                show: "problem",
              },
              { type: "entity", entity: "sensor.gone", at: [0.4, 0.2], display: "state" },
            ],
          },
        ],
      },
      { "sensor.t": ["4.25", { unit_of_measurement: "°C" }] },
    );
    const [t, gone] = card.markers.entities;
    expect(t?.lb.textContent).toBe("4.3 °C");
    expect(t?.b.classList.contains("quietok")).toBe(true);
    expect(t?.b.classList.contains("on")).toBe(false);
    expect(gone?.b.classList.contains("unavailable")).toBe(true);
    expect(gone?.lb.textContent).toBe("");
    const lb = t?.lb;
    set({ "sensor.t": ["4.25", { unit_of_measurement: "°C", friendly_name: "Fridge" }] });
    expect(t?.lb).toBe(lb);
    expect(t?.b.title).toBe("Fridge");
  });

  it("shows a climate's temperature, target, humidity, floor and CO2", async () => {
    const { card } = await mount(
      {
        tabs: [
          {
            id: "a",
            name: "A",
            items: [
              {
                type: "climate",
                at: [0.5, 0.5],
                climate: "climate.a",
                humidity: "sensor.h",
                floor: "sensor.f",
                co2: "sensor.c",
              },
              { type: "climate", at: [0.6, 0.5], temperature: "sensor.gone" },
            ],
          },
        ],
      },
      {
        "climate.a": [
          "heat",
          {
            current_temperature: 21,
            temperature: 22,
            hvac_action: "heating",
            friendly_name: "Room",
          },
        ],
        "sensor.h": "40",
        "sensor.f": "25",
        "sensor.c": "1500",
      },
    );
    const [a, gone] = card.markers.climates;
    expect(a?.v.textContent).toBe("21.0°");
    expect(a?.tg?.textContent).toBe("22.0°");
    expect(a?.hu?.textContent).toBe("40%");
    expect(a?.fo?.textContent).toBe("25.0°");
    expect(a?.co?.textContent).toBe("1500 ppm");
    expect(a?.co?.parentElement?.classList.contains("hi")).toBe(true);
    expect(a?.co?.parentElement?.classList.contains("vhi")).toBe(true);
    expect(a?.t.classList.contains("heating")).toBe(true);
    expect(a?.t.title).toMatch(/ · heating$/);
    expect(gone?.t.classList.contains("unavailable")).toBe(true);
    expect(gone?.t.title).not.toMatch(/heating/);
  });

  it("gives a camera's live view each new Home Assistant, and leaves one without it", async () => {
    const { card, set } = await mount({ tabs: ONE });
    const live = Object.assign(document.createElement("div"), { hass: fakeHass() });
    const still = document.createElement("div");
    card.cameras.views = [live, still];
    card._ids = ["sensor.x"];
    set({ "sensor.x": "1" });
    expect(live.hass).toBe(card._hass);
    expect("hass" in still).toBe(false);
  });

  it("draws the room's panel and the motion tab when they are shown", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "m",
          name: "M",
          items: [{ type: "motion", at: [0.5, 0.5], sensors: [{ entity: "binary_sensor.m" }] }],
        },
      ],
    });
    const motion = vi.spyOn(card.markers, "drawMotion");
    const panel = vi.spyOn(card.rooms.panel, "render").mockImplementation(() => undefined);
    card.rooms.current = { id: "x" } as unknown as NonNullable<HouseView["rooms"]["current"]>;
    card._render();
    expect(motion).toHaveBeenCalled();
    expect(panel).toHaveBeenCalled();
    card.rooms.current = null;
  });

  it("leaves the pictures alone while the day stays the same", async () => {
    const { card } = await mount({ tabs: ONE });
    dayImage(card).style.opacity = "0.3";
    card._render();
    expect(dayImage(card).style.opacity).toBe("0.3");
  });

  it("dims each room's own picture with the house, and goes on without rooms", async () => {
    const attic = {
      id: "attic",
      outline: [
        [0, 0],
        [0.1, 0],
        [0.1, 0.1],
      ],
    };
    const { card } = await mountRooms({ ...CONFIG, rooms: [...CONFIG.rooms, attic] });
    expect(card.rooms.list?.find((r) => r.id === "attic")?.imgs).toBeUndefined();
    const kitchen = card.rooms.list?.find((r) => r.id === "kitchen");
    const di = kitchen?.imgs?.di;
    expect(di?.style.opacity).toBe("1");
    card._day = 0.5;
    card._render();
    expect(di?.style.opacity).toBe("1");
    card.rooms.list = undefined;
    card._day = 0.5;
    card._render();
    expect(dayImage(card).style.opacity).toBe("1");
  });

  it("tints a neutral layer with what a colour of too few parts gives", async () => {
    const { card } = await mount(
      { tabs: ONE },
      { "light.neutral": ["on", { rgb_color: [255] }] },
      LAYERS,
    );
    expect(card._glows?.[0]?.parts[0]?.cm?.getAttribute("values")).toContain("NaN");
  });

  it("names a marker without an entity by nothing, and reads it as gone", async () => {
    const { card } = await mount({
      tabs: [{ id: "a", name: "A", items: [{ type: "light", at: [0, 0] }] }],
    });
    const light = { type: "light", at: [0, 0] } as unknown as LightItem;
    const b = document.createElement("button");
    const g = card.shadowRoot?.querySelector<HTMLElement>(".glow");
    const e = document.createElement("button");
    card.markers.lights = [{ it: light, b, si: null, layer: undefined }];
    card.markers.entities = [
      {
        it: { type: "entity", at: [0, 0] } as unknown as EntityItem,
        b: e,
        si: null,
        lb: document.createElement("span"),
      },
    ];
    card._render();
    expect(g?.style.opacity).toBe("0");
    expect(b.title).toBe("");
    expect(b.classList.contains("unavailable")).toBe(true);
    expect(e.getAttribute("aria-label")).toBe("");
  });

  it("marks only items as gone, not a room's chip", async () => {
    const { card } = await mount({
      tabs: [{ id: "a", name: "A", items: [{ type: "cover_room", id: "living", at: [0.5, 0.5] }] }],
    });
    const chip = card._els[0]?.el;
    expect(chip?._hv).toBeUndefined();
    card._render();
    expect(chip?.classList.contains("gone")).toBe(false);
  });
});
