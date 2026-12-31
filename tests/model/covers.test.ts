import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import { normItem, type CoverItem, type CoverRoomItem } from "../../src/config/card.ts";
import {
  cap,
  coverKey,
  covered,
  coveredNow,
  curtainGlyph,
  curtainName,
  doorLook,
  doorPoints,
  fabricMoves,
  fabricNow,
  fabricTarget,
  favorites,
  lastScene,
  moving,
  pointsAttr,
  position,
  roomCurtains,
  roomScenes,
  roomState,
  sceneName,
  skyStatus,
  onlyOpens,
  unreachable,
  type States,
} from "../../src/model/covers.ts";

function entity(
  id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  updated = "2026-01-01T10:00:00Z",
): HassEntity {
  return { entity_id: id, state, attributes, last_changed: updated, last_updated: updated };
}

function states(...list: HassEntity[]): States {
  return Object.fromEntries(list.map((e) => [e.entity_id, e]));
}

function cover(fields: Record<string, unknown>): CoverItem {
  const it = normItem({ type: "cover", at: [0.1, 0.2], ...fields }, "covers");
  if (it?.type !== "cover") throw new Error("not a cover");
  return it;
}

function chip(fields: Record<string, unknown>): CoverRoomItem {
  const it = normItem({ type: "cover_room", id: "den", name: "Den", ...fields }, "covers");
  if (it?.type !== "cover_room") throw new Error("not a room chip");
  return it;
}

const roller = cover({ entity: "cover.den_roller", cover_room: "den" });
const tdbu = cover({
  kind: "tdbu",
  top: "cover.den_top",
  bottom: "cover.den_bottom",
  cover_room: "den",
});
const win = cover({ kind: "window", entity: "cover.den_window", cover_room: "den" });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cap and coverKey", () => {
  it("puts the first letter in upper case", () => {
    expect(cap("living room")).toBe("Living room");
    expect(cap("")).toBe("");
  });

  it("knows a curtain by its entity, or by its top rail", () => {
    expect(coverKey(roller)).toBe("cover.den_roller");
    expect(coverKey(tdbu)).toBe("cover.den_top");
  });
});

describe("where the fabric is", () => {
  it("is all open or shut, as its state says, for a cover with no position, and 0 for none at all", () => {
    expect(position(undefined, "cover.den_roller")).toBe(0);
    expect(position(states(), undefined)).toBe(0);
    const bare = (state: string): readonly [ReturnType<typeof states>, string] => [
      states(entity("cover.den_roller", state)),
      "cover.den_roller",
    ];
    expect(
      ["open", "closing", "closed", "opening", "unknown"].map((s) => position(...bare(s))),
    ).toEqual([100, 100, 0, 0, 0]);
    expect(
      position(
        states(entity("cover.den_roller", "open", { current_position: 40 })),
        "cover.den_roller",
      ),
    ).toBe(40);
  });

  it("is from the top to the bottom rail for a top-down bottom-up curtain", () => {
    const s = states(
      entity("cover.den_top", "open", { current_position: 20 }),
      entity("cover.den_bottom", "open", { current_position: 30 }),
    );
    expect(fabricNow(tdbu, s)).toEqual([0.2, 0.7]);
  });

  it("hangs from the top for any other curtain", () => {
    const s = states(entity("cover.den_roller", "open", { current_position: 75 }));
    expect(fabricNow(roller, s)).toEqual([0, 0.25]);
  });

  it("is going to the target position, or stays where it is without one", () => {
    const s = (target: unknown): States =>
      states(entity("cover.den_roller", "open", { current_position: 50, target_position: target }));
    expect(fabricTarget(roller, s(0))).toEqual([0, 1]);
    expect(fabricTarget(roller, s("20"))).toEqual([0, 0.8]);
    expect(fabricTarget(roller, s(""))).toEqual([0, 0.5]);
    expect(fabricTarget(roller, s(null))).toEqual([0, 0.5]);
    expect(fabricTarget(roller, s(undefined))).toEqual([0, 0.5]);
    expect(fabricTarget(roller, s("None"))).toEqual([0, 0.5]);
    const t = states(
      entity("cover.den_top", "open", { target_position: 10 }),
      entity("cover.den_bottom", "open", { target_position: 40 }),
    );
    expect(fabricTarget(tdbu, t)).toEqual([0.1, 0.6]);
  });
});

describe("whether it covers the window", () => {
  it("covers while a window is anything but open", () => {
    expect(covered(win, states(entity("cover.den_window", "closed")))).toBe(true);
    expect(coveredNow(win, states(entity("cover.den_window", "open")))).toBe(false);
    expect(covered(win, undefined)).toBe(true);
    expect(coveredNow(cover({ kind: "window", entity: "cover.den_gone" }), states())).toBe(true);
  });

  it("covers when more than a sliver of fabric is down", () => {
    const s = states(
      entity("cover.den_roller", "open", { current_position: 100, target_position: 0 }),
    );
    expect(coveredNow(roller, s)).toBe(false);
    expect(covered(roller, s)).toBe(true);
  });
});

describe("moving the fabric", () => {
  it("sends one position to a plain curtain, kept within the window", () => {
    expect(fabricMoves(roller, -1, 2, undefined)).toEqual([
      { entity: "cover.den_roller", position: 0, when: "now" },
    ]);
    expect(fabricMoves(roller, 0, 0.25, undefined)).toEqual([
      { entity: "cover.den_roller", position: 75, when: "now" },
    ]);
  });

  it("moves only the rails of a top-down bottom-up curtain that are more than a step away", () => {
    const s = states(
      entity("cover.den_top", "open", { current_position: 20 }),
      entity("cover.den_bottom", "open", { current_position: 30 }),
    );
    expect(fabricMoves(tdbu, 0.2, 0.7, s)).toEqual([]);
    expect(fabricMoves(tdbu, 0.5, 0.7, s)).toEqual([
      { entity: "cover.den_top", position: 50, when: "now" },
    ]);
    expect(fabricMoves(tdbu, 0.5, 0.9, s)).toEqual([
      { entity: "cover.den_top", position: 50, when: "now" },
      { entity: "cover.den_bottom", position: 10, when: "soon" },
    ]);
  });

  it("holds the bottom rail back while both rails go up", () => {
    const s = states(
      entity("cover.den_top", "open", { current_position: 50 }),
      entity("cover.den_bottom", "open", { current_position: 10 }),
    );
    expect(fabricMoves(tdbu, 0.1, 0.5, s)).toEqual([
      { entity: "cover.den_top", position: 10, when: "now" },
      { entity: "cover.den_bottom", position: 50, when: "later" },
    ]);
    expect(fabricMoves(tdbu, 0.5, 0.5, s)).toEqual([
      { entity: "cover.den_bottom", position: 50, when: "soon" },
    ]);
  });
});

describe("a room's scenes", () => {
  const s = states(
    entity("scene.den_evening", "2026-01-01T18:00:00Z", { friendly_name: "Den  evening" }),
    entity("scene.den_morning", "2026-01-01T07:00:00Z", { friendly_name: "Den morning" }),
    entity("scene.den_never", "unknown"),
    entity("cover.den_roller", "open", {}, "2026-01-01T18:02:00Z"),
  );

  it("are the listed scenes Home Assistant has", () => {
    const r = { id: "den", scenes: ["scene.den_evening", "scene.gone", 7, "scene.den_never"] };
    expect(roomScenes(r, s)).toEqual(["scene.den_evening", "scene.den_never"]);
    expect(roomScenes(r, undefined)).toEqual([]);
    expect(roomScenes({ id: "den" }, s)).toEqual([]);
  });

  it("reports scenes that are no list", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(roomScenes({ id: "den", scenes: "scene.den_evening" }, s)).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("are named without the room's name or the words strip takes off", () => {
    expect(sceneName("scene.den_evening", s, { name: "den" })).toBe("Evening");
    expect(sceneName("scene.den_morning", s, { strip: ["Den"] })).toBe("Morning");
    expect(sceneName("scene.den_morning", s, { strip: "Hall", name: "Hall" })).toBe("Den morning");
    expect(sceneName("scene.den_never", s)).toBe("Scene.den_never");
    expect(sceneName("scene.den_morning", s, {})).toBe("Den morning");
  });

  it("know which ran last", () => {
    const r = { id: "den", scenes: ["scene.den_morning", "scene.den_evening", "scene.den_never"] };
    expect(lastScene(r, s)).toBe("scene.den_evening");
    expect(lastScene({ id: "den", scenes: ["scene.den_never"] }, s)).toBeNull();
    expect(lastScene(r, undefined)).toBeNull();
  });

  it("say the room's state: the last scene, Custom after a curtain moved, or its name", () => {
    const r = chip({ scenes: ["scene.den_evening"] });
    expect(roomState(chip({}), s, [roller])).toBe("Den");
    expect(roomState(r, s, [roller, win])).toBe("Evening");
    const later = {
      ...s,
      "cover.den_roller": entity("cover.den_roller", "open", {}, "2026-01-01T19:00:00Z"),
    };
    expect(roomState(r, later, [roller])).toBe("Custom");
    expect(roomState(r, later, [cover({ entity: "cover.den_other", cover_room: "den" })])).toBe(
      "Evening",
    );
    expect(roomState(r, later, [cover({ entity: "cover.den_roller", cover_room: "hall" })])).toBe(
      "Evening",
    );
  });

  it("have favorites: scenes Home Assistant has, and lists of actions", () => {
    const r = {
      favorites: ["scene.den_evening", "scene.gone", { items: ["light.den"] }, { scene: 3 }, 5],
    };
    expect(favorites(r, s)).toEqual([{ scene: "scene.den_evening" }, { items: ["light.den"] }]);
    expect(favorites({}, s)).toEqual([]);
  });
});

describe("a room's curtains", () => {
  const plain2 = cover({ entity: "cover.den_left", cover_room: "den" });
  const sky = cover({ entity: "cover.den_roof", cover_room: "den", protect: true });
  const hall = cover({ entity: "cover.hall_small", cover_room: "hall" });

  it("are each curtain of the room once, the protected ones apart", () => {
    const got = roomCurtains({ id: "den" }, [roller, roller, plain2, sky, hall, tdbu]);
    expect(got.groups).toBeNull();
    expect(got.plain).toEqual([roller, plain2, tdbu]);
    expect(got.protect).toEqual([sky]);
  });

  it("follow the groups, which may take another room's curtain, the rest in a group of their own", () => {
    const r = {
      id: "den",
      groups: [
        {
          name: "Front",
          covers: ["cover.den_bottom", "cover.hall_small", "cover.den_roof", "cover.none"],
        },
        { covers: "cover.den_left" },
        { name: "Empty", covers: [] },
        "nothing",
      ],
    };
    const got = roomCurtains(r, [roller, plain2, sky, hall, tdbu]);
    expect(got.groups).toEqual([
      { name: "Front", list: [tdbu, hall] },
      { name: "", list: [plain2] },
      { name: "", list: [roller] },
    ]);
    expect(got.plain).toEqual([tdbu, hall, plain2, roller]);
  });

  it("add no group of the rest when every curtain is in one", () => {
    const got = roomCurtains(
      { id: "den", groups: [{ name: "All", covers: ["cover.den_roller"] }] },
      [roller],
    );
    expect(got.groups).toEqual([{ name: "All", list: [roller] }]);
  });
});

describe("names and states in a curtain's window", () => {
  const s = states(
    entity("cover.den_roller", "open", { friendly_name: "den roller curtain" }),
    entity("cover.den_top", "open", { friendly_name: "Den Top" }),
    entity("cover.den_bare", "open", { friendly_name: "" }),
  );

  it("names a curtain without the words that only say it is one", () => {
    expect(curtainName(s, "cover.den_roller", "x")).toBe("Den roller");
    expect(curtainName(s, "cover.den_top", "x")).toBe("Den");
    expect(curtainName(s, "cover.den_bare", "cover.den_bare")).toBe("Cover.den_bare");
    expect(curtainName(s, undefined, "fallback curtain")).toBe("Fallback");
  });

  it("is going all the way its state says for a cover with no position", () => {
    const roller = (state: string) =>
      fabricTarget(
        { kind: "roller", entity: "cover.den_roller" } as never,
        states(entity("cover.den_roller", state)),
      );
    expect(["opening", "open", "closing", "closed"].map((s) => roller(s)[1])).toEqual([0, 0, 1, 1]);
  });

  it("only opens and closes when Home Assistant says it takes no position", () => {
    const f = (supported_features?: number): boolean =>
      onlyOpens(
        states(
          entity("cover.g", "open", supported_features === undefined ? {} : { supported_features }),
        ),
        "cover.g",
      );
    expect([f(), f(3), f(11), f(15), f(4)]).toEqual([false, true, true, false, false]);
  });

  it("says what a roof window or a garage door is doing", () => {
    expect(skyStatus(undefined)).toBe("Unavailable");
    expect(skyStatus(entity("cover.g", "unavailable"))).toBe("Unavailable");
    expect(skyStatus(entity("cover.g", "unknown"))).toBe("Unknown");
    expect(
      [undefined, "unavailable", "unknown", "open"].map((s) =>
        unreachable(s === undefined ? s : entity("cover.g", s)),
      ),
    ).toEqual([true, true, false, false]);
    expect(skyStatus(entity("cover.g", "opening"))).toBe("Opening…");
    expect(skyStatus(entity("cover.g", "closing"))).toBe("Closing…");
    expect(skyStatus(entity("cover.g", "closed"))).toBe("Closed");
    expect(skyStatus(entity("cover.g", "open", { current_position: 42.4 }))).toBe("Open 42%");
    expect(skyStatus(entity("cover.g", "open", { current_position: 100 }))).toBe("Open");
    expect(skyStatus(entity("cover.g", "open"))).toBe("Open");
    expect(moving(entity("cover.g", "closing"))).toBe(true);
    expect(moving(undefined)).toBe(false);
  });
});

describe("a garage door", () => {
  const gate = cover({
    kind: "garage",
    entity: "cover.gate",
    door: [
      [0.1, 0.2],
      [0.3, 0.4],
    ],
    room_door: [[0.5, 0.6]],
  });

  it("is drawn on the plan, or in the picture of the room door_room names, and no other", () => {
    expect(doorPoints(gate, null)).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
    expect(doorPoints(gate, "garage")).toBeNull();
    expect(doorPoints(gate, "den")).toBeNull();
    expect(
      doorPoints(cover({ entity: "cover.gate", door_room: "den", room_door: [[0, 0]] }), "den"),
    ).toEqual([[0, 0]]);
    expect(doorPoints(cover({ entity: "cover.gate", door: "nowhere" }), null)).toBeNull();
    expect(pointsAttr([[0.1, 0.2], [0.3, 0.4], "x"])).toBe("0.1,0.2 0.3,0.4 x");
  });

  it("looks shut, moving, open or unavailable", () => {
    expect(doorLook(entity("cover.gate", "closed"), false)).toEqual({
      cls: "door shut",
      closed: null,
    });
    expect(doorLook(entity("cover.gate", "open", { current_position: 1 }), true)).toEqual({
      cls: "door shut dim",
      closed: null,
    });
    expect(doorLook(entity("cover.gate", "opening", { current_position: 40 }), false)).toEqual({
      cls: "door moving",
      closed: 0.6,
    });
    expect(doorLook(entity("cover.gate", "open"), false)).toEqual({
      cls: "door open",
      closed: null,
    });
    expect(doorLook(entity("cover.gate", "unavailable"), false).cls).toBe("door open unavailable");
    expect(doorLook(undefined, false).cls).toBe("door open unavailable");
  });
});

describe("a curtain's marker", () => {
  it("draws the fabric with its stripes", () => {
    const g = curtainGlyph([0, 1 / 3], [0, 1 / 3]);
    expect(g.y).toBe(6);
    expect(g.h).toBeCloseTo(9);
    expect(g.shadow).toBeNull();
    expect(g.stripes).toEqual([9, 12]);
  });

  it("draws no fabric when it is all up", () => {
    expect(curtainGlyph([0, 0], [0, 0])).toEqual({ y: 6, h: 0, shadow: null, stripes: [] });
  });

  it("draws a shadow where it is going, when there is enough of it", () => {
    expect(curtainGlyph([0, 0], [0, 1]).shadow).toEqual({ y: 6, h: 27 });
    expect(curtainGlyph([0, 1], [0.5, 0.51]).shadow).toBeNull();
    expect(curtainGlyph([0, 1], [0.01, 1]).shadow).toBeNull();
  });
});
