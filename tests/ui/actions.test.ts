import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { find, hold, moreInfos, tabOf, tap } from "../fixtures/markers.ts";
import type { HouseViewCard } from "../../src/ui/card.ts";

const AT = [0.5, 0.5];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** The hass-action events the card fires, as Home Assistant receives them. */
function hassActions(card: HouseViewCard): unknown[] {
  const got: unknown[] = [];
  card.addEventListener("hass-action", (e) => {
    got.push(e instanceof CustomEvent ? e.detail : null);
  });
  return got;
}

describe("tap_action and hold_action on a thing", () => {
  it("hands Home Assistant's own actions to Home Assistant, as its cards do", async () => {
    const toggle = { action: "toggle" };
    const go = { action: "navigate", navigation_path: "/lovelace/1" };
    const m = await mount(
      tabOf([
        { type: "entity", entity: "switch.pump", at: AT, tap_action: toggle, hold_action: go },
      ]),
      { "switch.pump": "on" },
    );
    const got = hassActions(m.card);
    vi.useFakeTimers();
    const b = find(m.card, "button.ent");
    tap(b);
    hold(b);
    expect(got).toEqual([
      { config: { entity: "switch.pump", tap_action: toggle }, action: "tap" },
      { config: { entity: "switch.pump", hold_action: go }, action: "hold" },
    ]);
    expect(m.hass.calls).toEqual([]);
  });

  it("with tap_action none and a hold_action: a tap does nothing, a hold does its action", async () => {
    const m = await mount(
      tabOf([
        {
          type: "entity",
          entity: "switch.pump",
          at: AT,
          tap_action: { action: "none" },
          hold_action: { action: "more-info", entity: "sensor.flow" },
        },
      ]),
      { "switch.pump": "on" },
    );
    const ids = moreInfos(m.card);
    const got = hassActions(m.card);
    vi.useFakeTimers();
    const b = find(m.card, "button.ent");
    expect(b.classList.contains("notap")).toBe(false);
    tap(b);
    hold(b);
    expect(ids).toEqual(["sensor.flow"]);
    expect(got).toEqual([]);
    expect(m.hass.calls).toEqual([]);
  });
});

describe("the card's own actions", () => {
  it("need an entity where they act on one", async () => {
    const m = await mount(tabOf([]), {});
    const device = vi.spyOn(m.card, "_openDevice");
    const page = vi.spyOn(m.card, "_devicePage");
    for (const action of ["device", "device-page", "turn-on"] as const)
      m.card._runAction(m.card, undefined, {}, { action }, "tap");
    expect(device).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
    expect(m.hass.calls).toEqual([]);
  });

  it("turn-on turns on what is off, and leaves what is on", async () => {
    const m = await mount(tabOf([]), { "switch.off": "off", "switch.on": "on" });
    m.card._runAction(m.card, "switch.off", {}, { action: "turn-on" }, "tap");
    m.card._runAction(m.card, "switch.on", {}, { action: "turn-on" }, "tap");
    expect(m.hass.calls).toEqual([
      { domain: "homeassistant", service: "turn_on", data: { entity_id: "switch.off" } },
    ]);
  });
});
