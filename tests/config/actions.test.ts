import { describe, expect, it } from "vitest";
import { actionName, isCardAction, readAction } from "../../src/config/actions.ts";
import { useLanguage } from "../../src/core/i18n.ts";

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

describe("the card's own name of an action", () => {
  const perform = (service: unknown) => ({
    action: "perform-action" as const,
    perform_action: service,
  });

  it("is the card's word for a toggle and for the services whose meaning it knows", () => {
    expect(actionName({ action: "toggle" })).toBe("Toggle");
    expect(actionName(perform("switch.turn_on"))).toBe("Turn on");
    expect(actionName(perform("light.turn_off"))).toBe("Turn off");
    expect(actionName(perform("fan.toggle"))).toBe("Toggle");
    expect(actionName(perform("cover.open_cover"))).toBe("Open");
    expect(actionName(perform("cover.close_cover"))).toBe("Close");
    expect(actionName(perform("cover.stop_cover"))).toBe("Stop");
    expect(actionName(perform("valve.open_valve"))).toBe("Open");
    expect(actionName(perform("valve.close_valve"))).toBe("Close");
    expect(actionName(perform("button.press"))).toBe("Press");
  });

  it("is in Home Assistant's language", () => {
    useLanguage({ language: "da" });
    expect(actionName(perform("switch.turn_on"))).toBe("Tænd");
    expect(actionName(perform("button.press"))).toBe("Tryk");
  });

  it("is none for any other action or service", () => {
    expect(actionName({ action: "navigate", navigation_path: "/x" })).toBeUndefined();
    expect(actionName(perform("script.morning"))).toBeUndefined();
    expect(actionName(perform(undefined))).toBeUndefined();
  });
});
