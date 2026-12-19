import { describe, expect, it } from "vitest";
import {
  ANY,
  distance,
  issueText,
  nearest,
  unknownKeys,
  type KeysShape,
} from "../../src/config/schema.ts";

const ITEM: KeysShape = {
  keys: { type: ANY, entity: ANY, at: ANY, tap_action: { keys: { action: ANY, data: ANY } } },
  by: {
    key: "type",
    shapes: {
      light: { keys: { glow: ANY } },
      cover: { keys: { top: ANY, bottom: ANY }, renamed: { room: "cover_room" } },
    },
  },
  renamed: { tap: "tap_action" },
};

const HOUSE: KeysShape = {
  keys: {
    tabs: { list: { keys: { id: ANY, items: { list: ITEM } } } },
    windows: { map: { keys: { title: ANY } } },
    free: ANY,
  },
};

describe("the distance between two words", () => {
  it("counts the letters added, removed, changed or swapped", () => {
    expect(distance("tab", "tab")).toBe(0);
    expect(distance("tabs", "tab")).toBe(1);
    expect(distance("tap", "tab")).toBe(1);
    expect(distance("", "abc")).toBe(3);
    expect(distance("kitten", "sitting")).toBe(3);
    expect(distance("titel", "title")).toBe(1);
    expect(distance("ab", "ba")).toBe(1);
  });
});

describe("the key meant", () => {
  it("is one letter off in a short word, two in a longer one, and nothing further", () => {
    expect(nearest("enity", ["entity", "at"])).toBe("entity");
    expect(nearest("entityy", ["entity"])).toBe("entity");
    expect(nearest("ennity_", ["entity"])).toBe("entity");
    expect(nearest("tbs", ["tabs"])).toBe("tabs");
    expect(nearest("xy", ["tabs"])).toBeUndefined();
    expect(nearest("collor", ["color", "colour"])).toBe("color");
  });
});

describe("the keys a configuration holds that the card does not know", () => {
  it("are none in a configuration of known keys, whatever a free value holds", () => {
    expect(
      unknownKeys(
        {
          tabs: [
            {
              id: "a",
              items: [
                {
                  type: "light",
                  entity: "light.a",
                  glow: true,
                  tap_action: { action: "toggle", data: { x: 1 } },
                },
              ],
            },
          ],
          windows: { hall: { title: "Hall" } },
          free: { what: { ever: 1 } },
        },
        HOUSE,
      ),
    ).toEqual([]);
  });

  it("are found at any depth, in lists, named maps and a single value standing for a list", () => {
    expect(
      unknownKeys(
        {
          tabs: { id: "a", items: [{ type: "light", entity: "light.a", colour: 1 }] },
          windows: { hall: { titel: "Hall" } },
          tabz: [],
        },
        HOUSE,
      ),
    ).toEqual([
      { path: "tabs.items[0]", key: "colour" },
      { path: "windows.hall", key: "titel", hint: "title" },
      { path: "", key: "tabz", hint: "tabs" },
    ]);
  });

  it("depend on the kind a map names, or allow any kind's keys when it names none or one not known", () => {
    const items = (it: Record<string, unknown>) =>
      unknownKeys({ tabs: [{ items: [it] }] }, HOUSE).map((i) => i.key);
    expect(items({ type: "light", top: "cover.a" })).toEqual(["top"]);
    expect(items({ top: "cover.a", glow: true })).toEqual([]);
    expect(items({ type: "lamp", top: "cover.a", glow: true, nope: 1 })).toEqual(["nope"]);
  });

  it("name the new name of a renamed key", () => {
    const [issue] = unknownKeys({ tabs: [{ items: [{ tap: "toggle" }] }] }, HOUSE);
    expect(issue).toEqual({
      path: "tabs[0].items[0]",
      key: "tap",
      hint: "tap_action",
      renamed: true,
    });
    expect(issue && issueText(issue)).toBe("tabs[0].items[0]: tap is now called tap_action");
  });

  it("name the new name a kind gives a renamed key, only for that kind", () => {
    const at = (it: Record<string, unknown>) => unknownKeys({ tabs: [{ items: [it] }] }, HOUSE);
    expect(at({ type: "cover", room: "den" })).toEqual([
      { path: "tabs[0].items[0]", key: "room", hint: "cover_room", renamed: true },
    ]);
    expect(at({ type: "light", room: "den" })).toEqual([{ path: "tabs[0].items[0]", key: "room" }]);
  });

  it("work out the kind of a map that does not name it, as the card does", () => {
    const shape: KeysShape = {
      keys: {},
      by: {
        ...ITEM.by,
        key: "type",
        shapes: ITEM.by?.shapes ?? {},
        infer: (v) => (v.top ? "cover" : undefined),
      },
    };
    expect(unknownKeys({ top: "cover.a", room: "den" }, shape)).toEqual([
      { path: "", key: "room", hint: "cover_room", renamed: true },
    ]);
  });

  it("read as a line naming where the key is and the key meant", () => {
    expect(issueText({ path: "", key: "tabz", hint: "tabs" })).toBe(
      "tabz is not an option; did you mean tabs?",
    );
    expect(issueText({ path: "tabs[0]", key: "zz" })).toBe("tabs[0]: zz is not an option");
  });

  it("leave out keys starting with x- or _, where YAML anchors are kept", () => {
    expect(
      unknownKeys({ "x-common": { a: 1 }, _lamp: { b: 2 }, tabs: [{ _note: 1 }] }, HOUSE),
    ).toEqual([]);
  });

  it("are not looked for in a scalar where a map could be", () => {
    expect(unknownKeys({ tabs: [{ items: [{ tap_action: "toggle" }] }] }, HOUSE)).toEqual([]);
    expect(unknownKeys("text", HOUSE)).toEqual([]);
  });
});
