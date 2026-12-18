import { describe, expect, it } from "vitest";
import { isCardAction, readAction } from "../../src/config/actions.ts";

describe("an action written in the YAML", () => {
  it("is read with what it is given", () => {
    expect(readAction({ action: "navigate", navigation_path: "/lovelace/1" })).toEqual({
      action: "navigate",
      navigation_path: "/lovelace/1",
    });
  });

  it("takes every one of Home Assistant's actions and the card's own", () => {
    for (const action of [
      "more-info",
      "toggle",
      "perform-action",
      "navigate",
      "url",
      "assist",
      "none",
    ])
      expect(readAction({ action })?.action).toBe(action);
    for (const action of ["device", "device-page", "window", "media", "turn-on"])
      expect(readAction({ action })?.action).toBe(action);
  });

  it("is none when it is not written, not a map, or names no action the card knows", () => {
    expect(readAction(undefined)).toBeUndefined();
    expect(readAction("toggle")).toBeUndefined();
    expect(readAction({})).toBeUndefined();
    expect(readAction({ action: "fly" })).toBeUndefined();
  });

  it("tells the card's own actions from Home Assistant's", () => {
    expect(isCardAction({ action: "window" })).toBe(true);
    expect(isCardAction({ action: "toggle" })).toBe(false);
  });
});
