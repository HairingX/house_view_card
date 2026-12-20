import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HouseView } from "../../src/ui/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { CONFIG, STATES, mountRooms } from "../fixtures/rooms.ts";

/** A receiver with four inputs, a TV and a streamer behind one input. */
const MEDIA: Readonly<Record<string, StateSpec>> = {
  "media_player.receiver": [
    "on",
    {
      friendly_name: "Receiver",
      source_list: ["TV", "Radio", "Stream", "HDMI 4"],
      source: "TV",
      volume_level: 0.4,
      is_volume_muted: false,
      sound_mode_list: ["Stereo", "Movie"],
      sound_mode: "Movie",
    },
  ],
  "media_player.tv": "on",
  "media_player.streamer": [
    "playing",
    {
      media_title: "A song",
      media_artist: "A band",
      media_album_name: "An album",
      entity_picture: "/api/cover.jpg",
    },
  ],
};

const SHEET = {
  receiver: "media_player.receiver",
  tv: "media_player.tv",
  name: "Living room",
  source_icons: { Radio: "mdi:radio", Stream: "mdi:cast" },
  now_playing: { Stream: "media_player.streamer" },
};

async function open(
  sheet: Readonly<Record<string, unknown>> = SHEET,
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<{
  card: HouseView;
  body: HTMLElement;
  calls: () => unknown[];
  give: (s: Readonly<Record<string, StateSpec>>) => void;
}> {
  const m = await mountRooms(CONFIG, { ...STATES, ...MEDIA, ...states });
  m.card.media.open(sheet);
  const body = m.card.windows.el?.querySelector<HTMLElement>(".body");
  if (!body) throw new Error("no window");
  return {
    card: m.card,
    body,
    calls: () => m.hass().calls.map((c) => [c.service, c.data]),
    give: m.give,
  };
}

const q = <E extends Element = HTMLElement>(
  el: ParentNode,
  sel: string,
  type?: abstract new () => E,
): E => {
  const e = el.querySelector<E>(sel);
  if (!e || (type && !(e instanceof type))) throw new Error(`no ${sel}`);
  return e;
};

const inputs = (body: HTMLElement): HTMLButtonElement[] => [
  ...body.querySelectorAll<HTMLButtonElement>(".mx-src button"),
];

const input = (body: HTMLElement, name: string): HTMLButtonElement => {
  const b = inputs(body).find((x) => x.textContent === name);
  if (!b) throw new Error(`no input ${name}`);
  return b;
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.textContent = "";
});

describe("the media window", () => {
  it("opens only for a receiver", async () => {
    const { card } = await mountRooms();
    card.media.open(undefined);
    card.media.open({ tv: "media_player.tv" });
    expect(card.windows.el).toBeNull();
  });

  it("shows the receiver's inputs, the one in use, its volume, sound mode and power", async () => {
    const { card, body } = await open();
    expect(card.windows.el?.querySelector(".box")?.classList.contains("media")).toBe(true);
    expect(card.windows.el?.querySelector("h3 span")?.textContent).toBe("Living room");
    expect(q(body, ".mx-off").hidden).toBe(true);
    expect(inputs(body).map((b) => b.textContent)).toEqual(["TV", "Radio", "Stream", "HDMI 4"]);
    expect(input(body, "TV").classList.contains("cur")).toBe(true);
    const radio = input(body, "Radio");
    expect(radio.classList.contains("ic")).toBe(true);
    expect(q(radio, "span").textContent).toBe("Radio");
    expect(q<HTMLInputElement>(body, "input[type=range]").value).toBe("40");
    expect(q(body, ".vv").textContent).toBe("40%");
    const snd = q<HTMLSelectElement>(body, ".snd");
    expect([...snd.options].map((o) => o.value)).toEqual(["Stereo", "Movie"]);
    expect(snd.value).toBe("Movie");
    expect(q(body, ".mx-row").hidden).toBe(false);
    expect(q(body, ".mute").getAttribute("aria-pressed")).toBe("false");
    const pow = [...q(body, ".mx-pow").querySelectorAll("button")];
    expect(pow.map((b) => b.textContent.trim())).toEqual(["TV", "Receiver", "All off"]);
    expect(pow.map((b) => b.className)).toEqual(["on", "on", "alloff"]);
    // what plays on the TV input: the input itself
    expect(q(body, ".mx-now b").textContent).toBe("TV");
    expect(q(body, ".mx-now small").textContent).toBe("");
    expect(q(body, ".mx-now .tr").childElementCount).toBe(0);
  });

  it("leaves out the inputs it is told to, and those still named as they left the factory", async () => {
    const { body } = await open({ ...SHEET, hide_sources: ["Radio"], sources: "renamed" });
    expect(inputs(body).map((b) => b.textContent)).toEqual(["TV", "Stream"]);
  });

  it("is named by the open room, else by the receiver, else Media", async () => {
    const named = await open({ receiver: "media_player.receiver" });
    expect(named.card.windows.el?.querySelector("h3 span")?.textContent).toBe("Receiver");
    named.card.windows.close();
    const kitchen = named.card.rooms.list?.find((r) => r.id === "kitchen");
    if (!kitchen) throw new Error("no kitchen");
    named.card.rooms.open(kitchen, true);
    named.card.media.open({ receiver: "media_player.receiver" });
    expect(named.card.windows.el?.querySelector("h3 span")?.textContent).toBe("Kitchen");
    document.body.textContent = "";
    const bare = await open(
      { receiver: "media_player.receiver" },
      { "media_player.receiver": "on" },
    );
    expect(bare.card.windows.el?.querySelector("h3 span")?.textContent).toBe("Media");
    expect(q(bare.body, ".mx-h").hidden).toBe(true);
    expect(q(bare.body, ".mx-row").hidden).toBe(true);
    expect(q(bare.body, ".vv").textContent).toBe("–");
    expect(q(bare.body, ".mx-now b").textContent).toBe("");
  });
});

describe("the media window, drawn into a body without a heading", () => {
  it("still draws the inputs", async () => {
    const { card } = await mountRooms(CONFIG, { ...STATES, ...MEDIA });
    const body = document.createElement("div");
    vi.spyOn(card.windows, "open").mockReturnValue(body);
    card.media.open(SHEET);
    expect(inputs(body).map((b) => b.textContent)).toEqual(["TV", "Radio", "Stream", "HDMI 4"]);
  });
});

describe("an input picked", () => {
  it("is switched to at once on a receiver that is on, and pulses until the receiver has switched", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const { body, calls, give } = await open();
    const radio = input(body, "Radio");
    radio.click();
    vi.advanceTimersByTime(0);
    expect(calls()).toEqual([
      ["select_source", { entity_id: "media_player.receiver", source: "Radio" }],
    ]);
    expect(input(body, "Radio").classList.contains("pend")).toBe(true);
    expect(input(body, "TV").classList.contains("cur")).toBe(false);
    give({ "media_player.receiver": ["on", { ...attrs(), source: "Radio" }] });
    expect(input(body, "Radio").classList.contains("cur")).toBe(true);
    expect(input(body, "Radio").classList.contains("pend")).toBe(false);
  });

  it("wakes the receiver and the TV first, and is switched to once the receiver is awake", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const { body, calls } = await open(SHEET, {
      "media_player.receiver": ["off", attrs()],
      "media_player.tv": "off",
    });
    expect(input(body, "TV").classList.contains("cur")).toBe(false);
    expect(q<HTMLSelectElement>(body, ".snd").disabled).toBe(true);
    expect(q(body, ".mx-now").hidden).toBe(true);
    input(body, "Radio").click();
    expect(calls()).toEqual([
      ["turn_on", { entity_id: "media_player.receiver" }],
      ["turn_on", { entity_id: "media_player.tv" }],
    ]);
    vi.advanceTimersByTime(3999);
    expect(calls()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(calls()[2]).toEqual([
      "select_source",
      { entity_id: "media_player.receiver", source: "Radio" },
    ]);
  });

  it("stops pulsing after twenty seconds where the receiver never switches", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const { body, give } = await open({ receiver: "media_player.receiver" });
    input(body, "Radio").click();
    give({ "media_player.receiver": ["on", { ...attrs(), volume_level: 0.5 }] });
    expect(input(body, "Radio").classList.contains("pend")).toBe(true);
    vi.advanceTimersByTime(20001);
    give({ "media_player.receiver": ["on", { ...attrs(), volume_level: 0.6 }] });
    expect(input(body, "Radio").classList.contains("pend")).toBe(false);
    expect(input(body, "TV").classList.contains("cur")).toBe(true);
  });
});

describe("the volume", () => {
  it("is sent while the slider is dragged, at most every 300 ms, and once more on release", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const { body, calls, give } = await open();
    const sl = q<HTMLInputElement>(body, "input[type=range]");
    sl.value = "50";
    sl.dispatchEvent(new Event("input"));
    sl.value = "55";
    sl.dispatchEvent(new Event("input"));
    expect(q(body, ".vv").textContent).toBe("55%");
    expect(calls()).toEqual([
      ["volume_set", { entity_id: "media_player.receiver", volume_level: 0.5 }],
    ]);
    // while dragged, the receiver's own level does not move the slider
    give({ "media_player.receiver": ["on", { ...attrs(), volume_level: 0.2 }] });
    expect(sl.value).toBe("55");
    vi.advanceTimersByTime(301);
    sl.value = "60";
    sl.dispatchEvent(new Event("input"));
    sl.dispatchEvent(new Event("change"));
    // a new Home Assistant keeps its own calls
    expect(calls()).toEqual([
      ["volume_set", { entity_id: "media_player.receiver", volume_level: 0.6 }],
      ["volume_set", { entity_id: "media_player.receiver", volume_level: 0.6 }],
    ]);
    give({ "media_player.receiver": ["on", { ...attrs(), volume_level: 0.3 }] });
    expect(sl.value).toBe("30");
  });

  it("steps down and up, mutes, and sets the sound mode", async () => {
    const { body, calls, give } = await open();
    q(body, ".dn").click();
    q(body, ".up").click();
    q(body, ".mute").click();
    const snd = q<HTMLSelectElement>(body, ".snd");
    snd.value = "Stereo";
    snd.dispatchEvent(new Event("change"));
    expect(calls()).toEqual([
      ["volume_down", { entity_id: "media_player.receiver" }],
      ["volume_up", { entity_id: "media_player.receiver" }],
      ["volume_mute", { entity_id: "media_player.receiver", is_volume_muted: true }],
      ["select_sound_mode", { entity_id: "media_player.receiver", sound_mode: "Stereo" }],
    ]);
    give({ "media_player.receiver": ["on", { ...attrs(), is_volume_muted: true }] });
    const mute = q(body, ".mute");
    expect(mute.classList.contains("on")).toBe(true);
    expect(mute.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows Home Assistant's icons where it has them", async () => {
    vi.spyOn(customElements, "get").mockImplementation((n) =>
      n === "ha-icon" ? HTMLElement : undefined,
    );
    const { card, body, give } = await open();
    expect(q(body, ".mute ha-icon").getAttribute("icon")).toBe(card.icons.of("volume"));
    give({ "media_player.receiver": ["on", { ...attrs(), is_volume_muted: true }] });
    expect(q(body, ".mute ha-icon").getAttribute("icon")).toBe(card.icons.of("muted"));
    expect(q(body, ".mx-pow button ha-icon").getAttribute("icon")).toBe(card.icons.of("power"));
  });
});

describe("the power buttons", () => {
  it("turn off what is on and on what is off, and All off turns off both", async () => {
    const { body, calls } = await open(SHEET, { "media_player.tv": "standby" });
    const [tv, receiver, all] = [...q(body, ".mx-pow").querySelectorAll("button")];
    expect(tv?.className).toBe("");
    tv?.click();
    receiver?.click();
    all?.click();
    expect(calls()).toEqual([
      ["turn_on", { entity_id: "media_player.tv" }],
      ["turn_off", { entity_id: "media_player.receiver" }],
      ["turn_off", { entity_id: ["media_player.receiver", "media_player.tv"] }],
    ]);
  });

  it("are the receiver's alone without a TV, and none for a TV Home Assistant does not know", async () => {
    const alone = await open({ receiver: "media_player.receiver" });
    const bs = [...q(alone.body, ".mx-pow").querySelectorAll("button")];
    expect(bs.map((b) => b.textContent.trim())).toEqual(["Receiver", "All off"]);
    bs[1]?.click();
    expect(alone.calls()).toEqual([["turn_off", { entity_id: ["media_player.receiver"] }]]);
    document.body.textContent = "";
    const gone = await open({ ...SHEET, tv: "media_player.gone" });
    expect(
      [...q(gone.body, ".mx-pow").querySelectorAll("button")].map((b) => b.textContent.trim()),
    ).toEqual(["Receiver", "All off"]);
  });
});

describe("a receiver that does not answer", () => {
  it("asks to be woken, and nothing can be pressed", async () => {
    const { body } = await open(SHEET, { "media_player.receiver": ["unavailable", attrs()] });
    const off = q(body, ".mx-off");
    expect(off.hidden).toBe(false);
    expect(off.textContent).toContain("not reachable");
    expect(body.classList.contains("down")).toBe(true);
    expect(inputs(body).every((b) => b.disabled)).toBe(true);
    expect(q<HTMLInputElement>(body, "input[type=range]").disabled).toBe(true);
    expect(q(body, ".mx-now").hidden).toBe(true);
    const receiver = [...q(body, ".mx-pow").querySelectorAll("button")][1];
    expect(receiver?.disabled).toBe(true);
  });

  it("is down where Home Assistant does not know it", async () => {
    const { card, body } = await open({ ...SHEET, receiver: "media_player.gone" });
    expect(q(body, ".mx-off").hidden).toBe(false);
    expect(card.windows.el?.querySelector("h3 span")?.textContent).toBe("Living room");
  });
});

describe("what plays", () => {
  it("is the player behind the input: its title, artist, album and picture, and its buttons", async () => {
    const { card, body, calls, give } = await open(SHEET, {
      "media_player.receiver": ["on", { ...attrs(), source: "Stream" }],
    });
    expect(q(body, ".mx-now b").textContent).toBe("A song");
    expect(q(body, ".mx-now span").textContent).toBe("A band · An album");
    expect(q(body, ".mx-now small").textContent).toBe("Playing");
    const art = q(body, ".art");
    expect(art.style.backgroundImage).toBe('url("/api/cover.jpg")');
    const bs = [...q(body, ".tr").querySelectorAll("button")];
    expect(bs).toHaveLength(3);
    for (const b of bs) b.click();
    expect(calls()).toEqual([
      ["media_previous_track", { entity_id: "media_player.streamer" }],
      ["media_play_pause", { entity_id: "media_player.streamer" }],
      ["media_next_track", { entity_id: "media_player.streamer" }],
    ]);
    give({
      "media_player.receiver": ["on", { ...attrs(), source: "Stream" }],
      "media_player.streamer": ["paused", { media_title: "Show", app_name: "Tube" }],
    });
    expect(q(body, ".mx-now small").textContent).toBe("Paused");
    expect(q(body, ".mx-now span").textContent).toBe("Tube");
    // no picture of what plays: the input's own icon
    expect(art.style.backgroundImage).toBe("");
    expect(art.dataset.ic).toBe("mdi:cast");
    expect(q(body, ".tr").childElementCount).toBe(3);
    expect(card.icons.of("play")).toBeTruthy();
  });

  it("names no app that is only the title again, and has no buttons while the player is idle", async () => {
    const { body } = await open(SHEET, {
      "media_player.receiver": ["on", { ...attrs(), source: "Stream" }],
      "media_player.streamer": ["idle", { media_title: "Tube", app_name: "Tube" }],
    });
    expect(q(body, ".mx-now span").textContent).toBe("");
    expect(q(body, ".mx-now small").textContent).toBe("");
    expect(q(body, ".tr").childElementCount).toBe(0);
  });

  it("is the input alone, with its icon, where no player is behind it", async () => {
    const { body } = await open(SHEET, {
      "media_player.receiver": ["on", { ...attrs(), source: "Radio" }],
    });
    expect(q(body, ".mx-now b").textContent).toBe("Radio");
    expect(q(body, ".art").dataset.ic).toBe("mdi:radio");
  });

  it("is nothing on a receiver that names no input", async () => {
    const { body } = await open(SHEET, {
      "media_player.receiver": ["on", { ...attrs(), source: 3 }],
    });
    expect(q(body, ".mx-now b").textContent).toBe("");
    expect(q(body, ".art").dataset.ic).toBe("");
  });
});

/** The receiver's attributes as MEDIA gives them. */
function attrs(): Record<string, unknown> {
  const r = MEDIA["media_player.receiver"];
  return typeof r === "string" || !r ? {} : { ...r[1] };
}
