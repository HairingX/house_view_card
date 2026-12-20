import { describe, expect, it } from "vitest";
import {
  ANY,
  distance,
  issueText,
  nearest,
  speak,
  TEXT,
  unknownKeys,
  type KeysShape,
} from "../../src/config/schema.ts";
import { useLanguage } from "../../src/core/i18n.ts";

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

/** A tab and its windows, with texts the card shows. */
const SHOWN: KeysShape = {
  keys: {
    tabs: { list: { keys: { id: ANY, name: TEXT } } },
    windows: {
      map: {
        keys: { title: TEXT, names: { map: TEXT }, free: ANY },
        renamed: { heading: "title" },
      },
    },
  },
};

describe("a text the card shows", () => {
  it("is one text, a number, one text per language, or not written", () => {
    expect(
      unknownKeys(
        {
          tabs: [
            { id: "a", name: "Covers" },
            { id: "b", name: 2 },
            { id: "c", name: null },
          ],
          windows: {
            w: {
              title: { en: "Floor draft", da: "Gulvtræk" },
              names: { low: { en: "Low", da: "Lav" } },
            },
          },
        },
        SHOWN,
      ),
    ).toEqual([]);
  });

  it("is an issue where it is a list, a yes or no, an empty map or one not keyed by languages", () => {
    const issues = unknownKeys(
      {
        tabs: [
          { id: "a", name: ["Covers"] },
          { id: "b", name: true },
        ],
        windows: {
          w: { title: {}, names: { low: { english: "Low" } } },
          v: { title: { en: "Open", da: { text: "Åbn" } } },
        },
      },
      SHOWN,
    );
    expect(issues).toEqual([
      { path: "tabs[0]", key: "name", text: true },
      { path: "tabs[1]", key: "name", text: true },
      { path: "windows.w", key: "title", text: true },
      { path: "windows.w.names", key: "low", text: true },
      { path: "windows.v", key: "title", text: true },
    ]);
    expect(issueText({ path: "tabs[0]", key: "name", text: true })).toBe(
      "tabs[0]: name must be a text, or one text per language: { en: Open, da: Åbn }",
    );
    expect(unknownKeys({ en: "x" }, TEXT)).toEqual([]);
  });

  it("is spoken in one language, everywhere its shape shows one, and nowhere else", () => {
    const written = {
      tabs: [
        { id: "a", name: { en: "Covers", da: "Gardiner" } },
        { id: "b", name: "Lys" },
      ],
      windows: {
        w: {
          heading: { en: "Unit", da: "Anlæg" },
          names: { low: { en: "Low", da: "Lav" } },
          free: { en: "kept", da: "beholdt" },
        },
      },
      other: { en: "kept" },
    };
    expect(speak(written, SHOWN, "da")).toEqual({
      tabs: [
        { id: "a", name: "Gardiner" },
        { id: "b", name: "Lys" },
      ],
      windows: {
        w: { heading: "Anlæg", names: { low: "Lav" }, free: { en: "kept", da: "beholdt" } },
      },
      other: { en: "kept" },
    });
    expect(speak(written, SHOWN, "de")).toMatchObject({
      tabs: [{ name: "Covers" }, { name: "Lys" }],
    });
    useLanguage({ language: "da" });
    expect(speak({ tabs: { id: "a", name: { en: "Covers", da: "Gardiner" } } }, SHOWN)).toEqual({
      tabs: { id: "a", name: "Gardiner" },
    });
  });

  it("is left out where it is a map but no text, and left as written where it is no map", () => {
    expect(
      speak({ tabs: [{ name: {} }, { name: ["x"] }, { name: 2 }], windows: "w" }, SHOWN),
    ).toEqual({
      tabs: [{ name: undefined }, { name: ["x"] }, { name: 2 }],
      windows: "w",
    });
    expect(speak("plain", SHOWN)).toBe("plain");
  });
});
