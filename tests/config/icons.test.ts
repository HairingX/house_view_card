import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ICONS, isIconName, normIcons } from "../../src/config/icons.ts";

describe("the card's own icons", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("are known by name", () => {
    expect(isIconName("washer")).toBe(true);
    expect(isIconName("toString")).toBe(false);
    expect(DEFAULT_ICONS.washer).toBe("mdi:washing-machine");
  });

  it("are set by ui.icons, and what is wrong in it is said and left out", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(normIcons({ washer: "mdi:washer", nope: "mdi:x", dryer: "dryer", car: 3 })).toEqual({
      washer: "mdi:washer",
    });
    expect(warn).toHaveBeenCalledTimes(3);
    expect(normIcons(undefined)).toEqual({});
    expect(normIcons(null)).toEqual({});
    expect(normIcons(["mdi:x"])).toEqual({});
    expect(normIcons("mdi:x")).toEqual({});
    expect(warn).toHaveBeenCalledTimes(5);
  });
});
