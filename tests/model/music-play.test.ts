import { describe, expect, it } from "vitest";
import {
  busyText,
  failText,
  favNow,
  isStarted,
  maWho,
  parseCtx,
  parseSleep,
  settleCtx,
  snapshot,
  spNow,
  type CtxEntry,
} from "../../src/model/music-play.ts";
import { entity } from "../fixtures/hass.ts";
import {
  ALEX,
  KITCHEN,
  KITCHEN_MA,
  LOUNGE,
  PORCH,
  RECEIVER,
  SP_SAM,
  house,
  modelOf,
  room,
  song,
} from "../fixtures/music.ts";

/** The house with Morning Mix playing in the kitchen. */
function kitchenPlays(more: Readonly<Record<string, unknown>> = {}) {
  return modelOf({
    ...house(),
    [KITCHEN]: [
      "playing",
      { ...room("Kitchen")[1], ...song("One"), group_members: [KITCHEN], ...more },
    ],
  });
}

describe("what was started here, as kept", () => {
  it("reads what was started in each room, and leaves out anything else", () => {
    expect(
      parseCtx({
        a: { n: "Mix", key: "fav:Mix", qs: 4, ma: true, p: ALEX },
        b: { n: 3, qs: "x", ma: "yes" },
        c: "junk",
      }),
    ).toStrictEqual({
      a: { n: "Mix", key: "fav:Mix", qs: 4, ma: true, p: ALEX },
      b: { n: undefined, key: undefined, qs: null },
    });
    expect(parseCtx(null)).toStrictEqual({});
  });

  it("reads the sleep timers that are times", () => {
    expect(parseSleep({ a: 5, b: "6" })).toStrictEqual({ a: 5 });
    expect(parseSleep(undefined)).toStrictEqual({});
  });
});

describe("settleCtx", () => {
  const entry = (more: Partial<CtxEntry> = {}): CtxEntry => ({
    n: "Mix",
    key: "fav:Mix",
    qs: null,
    ...more,
  });

  it("forgets a room with nothing ready, unless its start is on its way", () => {
    const { md } = modelOf();
    const ctx = { [KITCHEN]: entry(), [LOUNGE]: entry({ key: undefined }) };
    expect(settleCtx(md, ctx, () => true)).toBe(true);
    expect(Object.keys(ctx)).toStrictEqual([KITCHEN]);
    expect(settleCtx(md, ctx, () => false)).toBe(true);
    expect(ctx).toStrictEqual({});
  });

  it("keeps the queue's size once the room plays, and forgets it when the queue changes", () => {
    const { md } = kitchenPlays();
    const ctx: Record<string, CtxEntry> = { [KITCHEN]: entry() };
    expect(settleCtx(md, ctx, () => true)).toBe(false);
    expect(settleCtx(md, ctx, () => false)).toBe(true);
    expect(ctx[KITCHEN]?.qs).toBe(5);
    expect(settleCtx(md, ctx, () => false)).toBe(false);
    expect(settleCtx(kitchenPlays({ queue_size: 9 }).md, ctx, () => false)).toBe(true);
    expect(ctx).toStrictEqual({});
  });

  it("takes a room without a queue size as -1", () => {
    const { md } = kitchenPlays({ queue_size: undefined });
    const ctx: Record<string, CtxEntry> = { [KITCHEN]: entry() };
    settleCtx(md, ctx, () => false);
    expect(ctx[KITCHEN]?.qs).toBe(-1);
    ctx[KITCHEN] = entry({ qs: 2 });
    expect(settleCtx(md, ctx, () => false)).toBe(true);
  });

  it("keeps music started through Music Assistant while Music Assistant plays it", () => {
    const ctx = { [KITCHEN]: entry({ ma: true, p: ALEX }) };
    expect(settleCtx(kitchenPlays().md, ctx, () => true)).toBe(false);
    expect(settleCtx(kitchenPlays().md, ctx, () => false)).toBe(true);
    expect(ctx).toStrictEqual({});
    const ma = modelOf({
      ...house(),
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], group_members: [KITCHEN] }],
      [KITCHEN_MA]: ["playing", { app_id: "music_assistant", media_title: "MA song" }],
    });
    const kept = { [KITCHEN]: entry({ ma: true, p: ALEX }) };
    expect(settleCtx(ma.md, kept, () => false)).toBe(false);
    maWho(ma.md, kept);
    expect(ma.md.unit(KITCHEN)?.who).toMatchObject({ status: "known", why: "ma" });
    expect(ma.md.unit(KITCHEN)?.who.p?.person).toBe(ALEX);
  });

  it("leaves whose it is alone where Music Assistant's music was not started here", () => {
    const ma = modelOf({
      ...house(),
      [KITCHEN_MA]: ["playing", { app_id: "music_assistant", media_title: "MA song" }],
    });
    maWho(ma.md, { [KITCHEN]: entry({ ma: true }) });
    expect(ma.md.unit(KITCHEN)?.who.status).toBe("unknown");
  });
});

describe("busyText", () => {
  it("asks to take rooms from whoever plays there, and says what stops", () => {
    const { md } = kitchenPlays();
    const g = md.unit(KITCHEN);
    expect(busyText([{ name: "Kitchen", busy: g }])).toStrictEqual({
      title: "Take Kitchen from Alex?",
      text: "One stops playing there.",
    });
    expect(
      busyText([
        { name: "Porch", busy: null },
        { name: "Lounge", busy: null },
      ]),
    ).toStrictEqual({ title: "Take Porch and Lounge?", text: "What plays there stops." });
  });
});

describe("what plays now from here", () => {
  it("finds a favorite by Sonos's playlist, or by what started it here", () => {
    const { md } = kitchenPlays({ media_playlist: "Morning Mix" });
    expect(favNow(md, "Morning Mix", undefined)?.id).toBe(KITCHEN);
    expect(favNow(md, "Jazz FM", undefined)).toBeNull();
    expect(favNow(md, "Jazz FM", { key: "fav:Jazz FM", coord: KITCHEN, what: "Jazz FM" })?.id).toBe(
      KITCHEN,
    );
    expect(favNow(md, "Jazz FM", { key: "fav:Jazz FM", coord: PORCH, what: "Jazz FM" })).toBeNull();
  });

  it("finds where a Spotify item started here plays", () => {
    const { md } = kitchenPlays();
    const uri = "spotify:track:a";
    expect(spNow(md, uri, undefined)).toBeNull();
    expect(spNow(md, uri, { key: `sp:${uri}`, coord: KITCHEN, what: "A" })).toBe(md.unit(KITCHEN));
    expect(spNow(md, uri, { key: `sp:${uri}`, coord: PORCH, what: "A" })).toBeNull();
    expect(spNow(md, uri, { key: `sp:${uri}`, coord: "stereo", what: "A" })).toBeNull();
    const h = house();
    const st = modelOf({
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
      [SP_SAM]: ["playing", { source: "Receiver Living", media_title: "Slow" }],
    });
    expect(spNow(st.md, uri, { key: `sp:${uri}`, coord: "stereo", what: "A" })).toStrictEqual({
      names: ["Receiver"],
    });
  });
});

describe("whether music started", () => {
  const T = 1_000_000;

  it("sees new music, music after none, or a few seconds gone by", () => {
    const states = {
      [KITCHEN]: entity(KITCHEN, "playing", { media_title: "A", media_content_id: "a" }),
    };
    const before = snapshot(states, KITCHEN, null, T);
    expect(before).toStrictEqual({ title: "A", cid: "a", playing: true, ma: null, t: T });
    expect(isStarted(states, KITCHEN, before, T + 1000)).toBe(false);
    expect(isStarted(states, KITCHEN, before, T + 7000)).toBe(true);
    const next = {
      [KITCHEN]: entity(KITCHEN, "playing", { media_title: "B", media_content_id: "a" }),
    };
    expect(isStarted(next, KITCHEN, before, T)).toBe(true);
    const other = {
      [KITCHEN]: entity(KITCHEN, "playing", { media_title: "A", media_content_id: "b" }),
    };
    expect(isStarted(other, KITCHEN, before, T)).toBe(true);
    const idle = snapshot({ [KITCHEN]: entity(KITCHEN, "idle") }, KITCHEN, undefined, T);
    expect(isStarted(states, KITCHEN, idle, T)).toBe(true);
    expect(isStarted({}, KITCHEN, idle, T)).toBe(false);
    expect(snapshot(undefined, KITCHEN, null, T).playing).toBe(false);
  });

  it("asks Music Assistant's player when it plays there", () => {
    const before = snapshot({}, KITCHEN, KITCHEN_MA, T);
    expect(before.ma).toStrictEqual({
      id: KITCHEN_MA,
      title: undefined,
      cid: undefined,
      playing: false,
    });
    const sonos = { [KITCHEN_MA]: entity(KITCHEN_MA, "playing", { app_id: "sonos" }) };
    expect(isStarted(sonos, KITCHEN, before, T)).toBe(false);
    const ma = { [KITCHEN_MA]: entity(KITCHEN_MA, "playing", { app_id: "music_assistant" }) };
    expect(isStarted(ma, KITCHEN, before, T)).toBe(true);
    expect(isStarted(undefined, KITCHEN, before, T)).toBe(false);
  });
});

describe("failText", () => {
  it("says a player cannot be reached, or what Home Assistant said, on one line", () => {
    expect(failText(undefined, "Kitchen")).toBe("Couldn't reach Kitchen. Check that it has power.");
    expect(failText(new Error("Request timed out"), "Kitchen")).toBe(
      "Couldn't reach Kitchen. Check that it has power.",
    );
    expect(failText({ message: "Bad thing\nmore" }, "Kitchen")).toBe("Kitchen: Bad thing");
    expect(failText({ message: "" }, "Kitchen")).toBe("Kitchen: [object Object]");
    expect(failText("x".repeat(200), "K")).toBe(`K: ${"x".repeat(120)}`);
  });
});
