import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALEX,
  DEN,
  DEN_MA,
  KITCHEN,
  KITCHEN_MA,
  LOUNGE,
  MUSIC,
  PORCH,
  RECEIVER,
  SAM,
  SP_ALEX,
  STUDY,
  flush,
  house,
  openMusic,
  room,
  song,
} from "../fixtures/music.ts";
import { loadFav, sign } from "../../src/ui/music/play.ts";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-01-01T00:10:00Z") });
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("Play music on a tablet", () => {
  it("offers where it plays, whose music, and the person's Sonos favorites with their pictures", async () => {
    const { all, text, $ } = await openMusic();
    expect(all('#music [data-act="ptarget"]').map((b) => b.textContent)).toEqual([
      "Sonos",
      "Google",
      "Receiver· Off",
    ]);
    expect(all('#music [data-act="proom"]').map((b) => b.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(all('#music [data-act="pperson"]').map((b) => b.textContent)).toEqual([
      "AAlex",
      "Sam",
      "Shared",
    ]);
    expect(text("#music .tile .tn")).toBe("Morning Mix");
    expect(text("#music .tile .ts")).toBe("Alex's Spotify");
    expect($("#music .tile img").getAttribute("src")).toBe("/api/media_proxy/mix.jpg?authSig=x");
    expect(all('#music [data-act="ptab"]').map((b) => b.textContent.trim())).toEqual([
      "Sonos favorites",
      "Spotify",
    ]);
  });

  it("plays a favorite in the chosen room, and shows it playing there", async () => {
    const { sim, tap, text } = await openMusic();
    await tap('#music [data-act="pfav"]');
    expect(sim.of("media_player.select_source")).toEqual([
      { entity_id: KITCHEN, source: "Morning Mix" },
    ]);
    expect(text("#snack span")).toBe("Starting Morning Mix in Kitchen…");
    expect(text("#music .tile .ts")).toBe("Playing in Kitchen");
    expect(text("#list .grow.sel .gc")).toBe("Morning Mix");
  });

  it("shows a favorite starting until the room plays it", async () => {
    const { sim, tap, text, $ } = await openMusic();
    sim.act = false;
    await tap('#music [data-act="pfav"]');
    expect(text("#music .tile .ts")).toBe("Starting…");
    expect(text("#list .grow.sel .gt")).toBe("Starting Morning Mix…");
    expect(text("#np .gt")).toBe("Starting Morning Mix…");
    expect($("#list .grow.sel .rb").getAttribute("aria-label")).toBe("Starting");
    await vi.advanceTimersByTimeAsync(31000);
    expect(text("#snack span")).toBe("Morning Mix didn't start. Try again.");
    expect(text("#list .grow.sel .gt")).toBe("Not playing");
  });

  it("shows the shared favorites and another person's", async () => {
    const { tap, all, text } = await openMusic();
    await tap('#music [data-act="pperson"][data-p="shared"]');
    expect(all("#music .tile .tn").map((e) => e.textContent)).toEqual(["Jazz FM"]);
    expect(text("#music .tile .ts")).toBe("Radio");
    await tap(`#music [data-act="pperson"][data-p="${SAM}"]`);
    expect(text("#music .tile .ts")).toBe("Sam's Spotify");
    expect(text("#music .tile img") === "" && all("#music .tile img")[0]?.getAttribute("src")).toBe(
      "https://example.com/sam.jpg",
    );
    expect(localStorage.getItem("house-music:lastPerson")).toBe(JSON.stringify(SAM));
  });

  it("says when a person has no favorites", async () => {
    const { tap, text } = await openMusic({ ...MUSIC, favorites: { "Jazz FM": SAM } });
    expect(text("#music .note2")).toBe("No Sonos favorites for Alex.");
    await tap('#music [data-act="pperson"][data-p="shared"]');
    expect(text("#music .tile .tn")).toBe("Morning Mix");
    const shared = await openMusic({ ...MUSIC, favorites: {} });
    expect(shared.all('#music [data-act="pperson"]')).toHaveLength(3);
  });

  it("says when there is no shared favorite", async () => {
    const { all, page } = await openMusic({
      ...MUSIC,
      favorites: { "Morning Mix": ALEX, "Jazz FM": SAM, "Sam Hits": SAM },
    });
    expect(all('#music [data-act="pperson"]')).toHaveLength(2);
    if (page.pl) page.pl.person = "shared";
    page.render(true);
    expect(all("#music .note2")[0]?.textContent).toBe("No shared favorites.");
  });

  it("asks for a room when none is chosen, and groups the rooms chosen", async () => {
    const { sim, tap, text, $ } = await openMusic();
    await tap(`#music [data-act="proom"][data-e="${KITCHEN}"]`);
    expect(text("#music .hint")).toBe("Pick one or more speakers.");
    expect($('#music [data-act="pfav"]').getAttribute("aria-disabled")).toBe("true");
    await tap('#music [data-act="pfav"]');
    expect(sim.calls).toEqual([]);
    await tap(`#music [data-act="proom"][data-e="${LOUNGE}"]`);
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap('#music [data-act="pfav"]');
    expect(sim.calls.map((c) => c.service)).toEqual(["join", "select_source"]);
    expect(sim.of("media_player.join")).toEqual([{ entity_id: LOUNGE, group_members: [PORCH] }]);
    expect(text("#snack span")).toBe("Starting Morning Mix in Lounge and Porch…");
  });

  it("keeps the coordinator that holds most of the rooms, and lets the others go", async () => {
    const gm = { group_members: [KITCHEN, LOUNGE, PORCH] };
    const states = {
      ...house(),
      [KITCHEN]: ["paused", { ...room("Kitchen")[1], ...song("Old"), ...gm }] as const,
      [LOUNGE]: ["paused", { ...room("Lounge")[1], ...gm }] as const,
      [PORCH]: ["paused", { ...room("Porch")[1], ...gm }] as const,
    };
    const { sim, tap } = await openMusic(MUSIC, states);
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap(`#music [data-act="proom"][data-e="${STUDY}"]`);
    await tap('#music [data-act="pfav"]');
    expect(sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `unjoin ${PORCH}`,
      `join ${KITCHEN}`,
      `select_source ${KITCHEN}`,
    ]);
  });

  it("stops when a room can't leave or join", async () => {
    const gm = { group_members: [KITCHEN, LOUNGE] };
    const states = {
      ...house(),
      [KITCHEN]: ["paused", { ...room("Kitchen")[1], ...song("Old"), ...gm }] as const,
      [LOUNGE]: ["paused", { ...room("Lounge")[1], ...gm }] as const,
    };
    const { sim, tap } = await openMusic(MUSIC, states);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    sim.fail.set("media_player.unjoin", new Error("timed out"));
    await tap(`#music [data-act="proom"][data-e="${LOUNGE}"]`);
    await tap('#music [data-act="pfav"]');
    expect(sim.of("media_player.select_source")).toEqual([]);
    sim.fail.clear();
    sim.fail.set("media_player.join", new Error("refused"));
    await tap(`#music [data-act="proom"][data-e="${LOUNGE}"]`);
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap('#music [data-act="pfav"]');
    expect(sim.of("media_player.select_source")).toEqual([]);
    sim.fail.clear();
    sim.fail.set("media_player.select_source", new Error("bad"));
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap('#music [data-act="pfav"]');
    expect(sim.of("media_player.select_source")).toHaveLength(1);
  });

  it("asks before it takes rooms someone else uses", async () => {
    const states = house();
    states[LOUNGE] = [
      "playing",
      { ...room("Lounge")[1], ...song("Theirs", "5"), group_members: [LOUNGE] },
    ];
    states[PORCH] = [
      "playing",
      {
        ...room("Porch")[1],
        ...song("Radio X", "9", { media_content_id: "x-rincon-mp3radio:x" }),
        group_members: [PORCH],
      },
    ];
    const { sim, tap, text, page } = await openMusic(MUSIC, states);
    await tap(`#list [data-g="${KITCHEN}"]`);
    expect(page.sel).toBe(KITCHEN);
    await tap(`#music [data-act="proom"][data-e="${LOUNGE}"]`);
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap('#music [data-act="pfav"]');
    expect(text("#scrim h2")).toBe("Take Lounge and Porch from Sam?");
    expect(text("#scrim p")).toBe("Theirs and Radio X stops playing there.");
    expect(text("#scrim .pri")).toBe("Take them");
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true });
    text("#scrim h2");
    page.el.dispatchEvent(esc);
    await flush();
    expect(sim.calls).toEqual([]);
    await tap(`#music [data-act="proom"][data-e="${PORCH}"]`);
    await tap('#music [data-act="pfav"]');
    expect(text("#scrim .pri")).toBe("Take Lounge");
    await tap('#scrim [data-r="1"]');
    expect(sim.calls.map((c) => c.service)).toEqual(["join", "select_source"]);
  });

  it("plays through the Google speaker chosen, from Spotify only", async () => {
    const { tap, text, all, $ } = await openMusic();
    await tap('#music [data-act="ptarget"][data-t="speaker"]');
    expect(text("#music .hint")).toBe("Pick a Google speaker.");
    expect(all('#music [data-act="pspk"]').map((b) => b.textContent)).toEqual(["Den speaker"]);
    expect($('#music [data-act="ptab"][data-t="fav"]').textContent.trim()).toBe(
      "Sonos favorites · Sonos only",
    );
    await tap(`#music [data-act="pspk"][data-e="${DEN}"]`);
    expect($(`#music [data-act="pspk"]`).getAttribute("aria-checked")).toBe("true");
    expect(all("#music .tile .tn").map((e) => e.textContent)).toEqual([
      "Playlists",
      "Liked songs",
      "Recently played",
      "Albums",
      "Top tracks",
    ]);
    await tap('#music [data-act="ptarget"][data-t="sonos"]');
    expect($('#music [data-act="ptab"][data-t="sp"]').getAttribute("aria-selected")).toBe("true");
  });

  it("asks for a person with Spotify for a Google speaker", async () => {
    const m = { ...MUSIC, people: [{ person: ALEX, spotify: SP_ALEX }, { person: SAM }] };
    const { tap, text, all } = await openMusic(m);
    await tap(`#music [data-act="pperson"][data-p="${SAM}"]`);
    await tap('#music [data-act="ptarget"][data-t="speaker"]');
    expect(all("#music .hint").map((e) => e.textContent)).toEqual([
      "Pick a Google speaker.",
      "Music on the Google speakers comes from Spotify. Choose a person with Spotify below.",
    ]);
    expect(all('#music [data-act="ptab"]')).toHaveLength(0);
    expect(text("#music")).not.toContain("Playlists");
  });

  it("picks the chosen speaker when it is the chosen room", async () => {
    const states = house();
    states[DEN] = ["playing", { friendly_name: "Den speaker", media_title: "Talk" }];
    states[DEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Talk" }];
    const { tap, $, page } = await openMusic(MUSIC, states);
    expect(page.sel).toBe(DEN);
    expect(page.pl?.target).toBe("speaker");
    await tap('#music [data-act="ptarget"][data-t="sonos"]');
    if (page.pl) page.pl.spk = null;
    await tap('#music [data-act="ptarget"][data-t="speaker"]');
    expect($(`#music [data-act="pspk"]`).getAttribute("aria-checked")).toBe("true");
  });

  it("starts the stereo only through a Spotify that sees it", async () => {
    const { tap, all, text } = await openMusic();
    await tap('#music [data-act="ptarget"][data-t="stereo"]');
    expect(text("#music .hint")).toBe("The stereo is off. It turns on when you play.");
    expect(all("#music .tile .tn")[0]?.textContent).toBe("Continue on the stereo");
    await tap(`#music [data-act="pperson"][data-p="${SAM}"]`);
    expect(all("#music .hint").map((e) => e.textContent)).toEqual([
      "The stereo is off. It turns on when you play.",
      "Sam's Spotify can't see Receiver right now. Choose it once in the Spotify app on a phone; then it can be started from here.",
    ]);
    await tap('#music [data-act="pperson"][data-p="shared"]');
    expect(all("#music .hint")[1]?.textContent).toBe(
      "Music on Receiver plays through someone's Spotify. Choose a person below.",
    );
  });

  it("says the stereo's state where it plays", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "TV" }];
    const { tap, text, sim } = await openMusic(MUSIC, states);
    expect(text('#music [data-t="stereo"] small')).toBe("· TV is using it");
    await tap('#music [data-act="ptarget"][data-t="stereo"]');
    expect(text("#music .hint")).toBe(
      "The TV is using the stereo. Its sound stops while music plays.",
    );
    sim.set(RECEIVER, "playing", { source: "Spotify" });
    sim.push();
    await flush();
    await tap('#music [data-act="ptarget"][data-t="sonos"]');
    expect(text('#music [data-t="stereo"] small')).toBe("· Playing");
    sim.set(RECEIVER, "on", { source: "Spotify" });
    sim.push();
    await flush();
    expect(text('#music [data-t="stereo"]')).toBe("Receiver");
    sim.set(RECEIVER, "unavailable");
    sim.push();
    await flush();
    expect(text('#music [data-t="stereo"] small')).toBe("· Unavailable");
  });

  it("chooses Music Assistant or Sonos to play through, and says when Music Assistant is down", async () => {
    const { tap, all, text, sim } = await openMusic();
    expect(all('#music [data-act="pvia"]').map((b) => b.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
    ]);
    await tap('#music [data-act="pvia"][data-v="sonos"]');
    expect(localStorage.getItem("house-music:via")).toBe('"sonos"');
    expect(all('#music [data-act="pvia"]').map((b) => b.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
    ]);
    expect(all('#music [data-act="ptarget"]')).toHaveLength(2);
    await tap('#music [data-act="pvia"][data-v="assistant"]');
    sim.set(KITCHEN_MA, "unavailable");
    sim.set(DEN_MA, "unavailable");
    sim.push();
    await flush();
    expect(text("#music .hint")).toBe(
      "Music Assistant isn't answering. Spotify plays through Sonos meanwhile.",
    );
  });

  it("offers Spotify on Sonos only to the linked account when Music Assistant can't play there", async () => {
    const { tap, all } = await openMusic({ ...MUSIC, play_through: ["sonos"] });
    expect(all('#music [data-act="ptab"]').map((b) => b.textContent.trim())).toEqual([
      "Sonos favorites",
      "Spotify",
    ]);
    await tap('#music [data-act="ptab"][data-t="sp"]');
    await tap(`#music [data-act="pperson"][data-p="${SAM}"]`);
    expect(all('#music [data-act="ptab"]').map((b) => b.textContent.trim())).toEqual([
      "Sonos favorites",
    ]);
  });

  it("labels a Spotify that only sees the stereo", async () => {
    const m = { ...MUSIC, play_through: ["sonos"], link_account: SAM };
    const { all } = await openMusic(m);
    const sp = all('#music [data-act="ptab"]')[1];
    expect(sp?.textContent.trim()).toBe("Spotify · stereo only");
    expect(sp?.getAttribute("aria-disabled")).toBe("true");
  });

  it("asks nothing when there is neither a stereo nor a speaker to play through", async () => {
    const m = { rooms: [KITCHEN], people: [{ person: ALEX }] };
    const { all, text } = await openMusic(m);
    expect(all('#music [data-act="ptarget"]')).toHaveLength(0);
    expect(all('#music [data-act="pvia"]')).toHaveLength(0);
    expect(text("#music .note2")).toBe("No Sonos favorites for Alex.");
  });

  it("gets the favorites again after ten minutes, and later after a failure", async () => {
    const { sim, page } = await openMusic();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const n = sim.ws.length;
    await loadFav(page);
    expect(sim.ws.length).toBe(n);
    vi.setSystemTime(new Date("2026-01-01T00:21:00Z"));
    const ok = sim.answer;
    sim.answer = (m) => {
      if (m.type === "auth/sign_path") throw new Error("no");
      if (m.media_content_type === "favorites")
        return { children: [{ title: "Morning Mix", thumbnail: "/x.jpg", can_expand: false }] };
      return ok(m);
    };
    await loadFav(page);
    expect(page.fav.img["Morning Mix"]).toBe("/x.jpg");
    vi.setSystemTime(new Date("2026-01-01T00:32:00Z"));
    sim.answer = () => {
      throw new Error("down");
    };
    await loadFav(page);
    expect(page.fav.at).toBe(Date.now() - 540000);
    sim.answer = (m) => (m.type === "auth/sign_path" ? {} : ok(m));
    expect(await sign(page, "/y.jpg")).toBe("/y.jpg");
  });

  it("gets no favorites while no room answers", async () => {
    const states = house();
    for (const id of [KITCHEN, LOUNGE, PORCH, STUDY]) states[id] = ["unavailable", {}];
    const { sim } = await openMusic(MUSIC, states);
    expect(sim.ws).toEqual([]);
  });
});

describe("Play music on a phone", () => {
  it("opens Music for a room with nothing, with where and whose as rows that open", async () => {
    const { tap, $, text, all } = await openMusic(MUSIC, house(), { width: 400, height: 800 });
    expect($("#music").textContent).toBe("");
    await tap(`#list [data-g="${LOUNGE}"]`);
    expect($("#mlayer").hidden).toBe(false);
    expect(all("#mlayer .srow2").map((b) => b.textContent.trim())).toEqual([
      "Plays inLounge",
      "AMusic fromAlex (you)",
    ]);
    await tap('#mlayer [data-act="acc"][data-k="where"]');
    expect(all('#mlayer [data-act="proom"]')).toHaveLength(4);
    await tap(`#mlayer [data-act="proom"][data-e="${LOUNGE}"]`);
    expect(text('#mlayer [data-k="where"] b')).toBe("Pick speakers");
    await tap('#mlayer [data-act="ptarget"][data-t="stereo"]');
    expect(text('#mlayer [data-k="where"] b')).toBe("Receiver");
    await tap('#mlayer [data-act="ptarget"][data-t="speaker"]');
    expect(text('#mlayer [data-k="where"] b')).toBe("Pick a Google speaker");
    await tap(`#mlayer [data-act="pspk"][data-e="${DEN}"]`);
    expect(text('#mlayer [data-k="where"] b')).toBe("Den speaker");
    await tap('#mlayer [data-act="acc"][data-k="who"]');
    await tap('#mlayer [data-act="pperson"][data-p="shared"]');
    expect(text('#mlayer [data-k="who"] b')).toBe("Shared");
    await tap(`#mlayer [data-act="pperson"][data-p="${SAM}"]`);
    expect(text('#mlayer [data-k="who"] b')).toBe("Sam");
    expect($('#mlayer [data-k="who"] img').getAttribute("src")).toBe("/sam.png");
    await tap('#mlayer [data-act="mclose"]');
    expect($("#mlayer").hidden).toBe(true);
  });

  it("opens Now playing for a room with music, and Play music from it, and back", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    const { tap, $, all } = await openMusic(MUSIC, states, { width: 400, height: 800 });
    await tap(`#list [data-g="${PORCH}"]`);
    expect($("#layer").hidden).toBe(false);
    expect(all("#layer .vcard .vn").map((e) => e.textContent)).toEqual(["Porch"]);
    await tap('#layer [data-act="else"]');
    expect($("#layer").hidden).toBe(true);
    expect($("#mlayer").hidden).toBe(false);
    await tap('#mlayer [data-act="pback"]');
    expect($("#layer").hidden).toBe(false);
    await tap('#layer [data-act="npclose"]');
    expect($("#layer").hidden).toBe(true);
    await tap('[data-act="play-new"]');
    expect($("#mlayer").hidden).toBe(false);
    expect($("#mlayer .ph button").getAttribute("data-act")).toBe("mclose");
  });

  it("shows a group's rooms as cards, each with a menu to take it out", async () => {
    const gm = { group_members: [KITCHEN, LOUNGE] };
    const states = {
      ...house(),
      [KITCHEN]: [
        "playing",
        { ...room("Kitchen")[1], ...song("Fast Car"), ...gm, is_volume_muted: true },
      ] as const,
      [LOUNGE]: ["playing", { ...room("Lounge")[1], ...gm, is_volume_muted: true }] as const,
    };
    const { tap, all, text, sim, $ } = await openMusic(MUSIC, states, { width: 400, height: 800 });
    await tap('#np [data-act="np"].npi');
    expect(all("#layer .vcard .vn").map((e) => e.textContent)).toEqual([
      "Group volume",
      "Kitchen",
      "Lounge",
    ]);
    expect(text(`#layer [data-pct="${KITCHEN}"]`)).toBe("Muted · 30%");
    expect(all("#layer .chips .lbl")).toHaveLength(0);
    await tap(`#layer [data-act="roommenu"][data-e="${LOUNGE}"]`);
    expect(text("#scrim h2")).toBe("Lounge");
    await tap('#scrim [data-r="0"]');
    expect(sim.of("media_player.unjoin")).toEqual([]);
    await tap(`#layer [data-act="roommenu"][data-e="${LOUNGE}"]`);
    await tap('#scrim [data-r="1"]');
    expect(sim.of("media_player.unjoin")).toEqual([{ entity_id: LOUNGE }]);
    expect($("#layer")).toBeTruthy();
  });

  it("has a phone's controls for a group: clear, queue and the sleep timer as icons", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    const { tap, $, text } = await openMusic(MUSIC, states, { width: 400, height: 800 });
    await tap('#np [data-act="np"].npi');
    expect($('#layer [data-act="clear"]').getAttribute("aria-label")).toBe("Clear Porch");
    expect($('#layer [data-act="sleep"]').getAttribute("aria-label")).toBe("Sleep timer");
    await tap('#layer [data-act="sleep"]');
    await tap('#scrim [data-m="15"]');
    await tap("#scrim [data-done]");
    expect($('#layer [data-act="sleep"]').getAttribute("aria-label")).toBe(
      "Sleep timer: music stops at 00:25",
    );
    await tap('#layer [data-act="queue"]');
    expect($('#layer [data-act="qback"]').className).toBe("ib flat");
    await tap('#layer [data-act="qback"]');
    expect(text("#layer .pt1")).toBe("Porch");
    await tap('#np [data-act="np"].npx');
    expect($("#layer").hidden).toBe(true);
  });

  it("shows the stereo's Now playing as a phone shows it", async () => {
    const states = house();
    states[RECEIVER] = [
      "playing",
      { ...states[RECEIVER]?.[1], source: "NET RADIO", media_title: "Radio One" },
    ];
    const { tap, $, all } = await openMusic(MUSIC, states, { width: 400, height: 800 });
    await tap('#np [data-act="np"].npi');
    expect($("#layer h1").textContent).toBe("Receiver");
    expect($('#layer [data-act="stoff"]').getAttribute("aria-label")).toBe("Turn off Receiver");
    expect(all("#layer .vcard")).toHaveLength(1);
    await tap('#layer [data-act="else"]');
    expect($("#mlayer").hidden).toBe(false);
  });

  it("moves Now playing between a sheet and a screen of its own as the page changes size", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    const { tap, $, page } = await openMusic(MUSIC, states);
    await tap('#np [data-act="np"].npi');
    expect($("#sheet").hidden).toBe(false);
    vi.spyOn(page.el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 400));
    page._layout();
    page._layout();
    expect($("#layer").hidden).toBe(false);
    expect($("#sheet").hidden).toBe(true);
    vi.spyOn(page.el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 800));
    page._layout();
    expect($("#sheet").hidden).toBe(false);
    page.mopen = true;
    vi.spyOn(page.el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 800));
    page._layout();
    page.layer = null;
    vi.spyOn(page.el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 800));
    page._layout();
    expect(page.mopen).toBe(false);
  });
});
