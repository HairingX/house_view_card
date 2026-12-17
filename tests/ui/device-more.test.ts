import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { fakeHass, type StateSpec } from "../fixtures/hass.ts";
import { find, tabOf } from "../fixtures/markers.ts";
import type { EntityEntry } from "../../src/core/hass.ts";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const STATES: Record<string, StateSpec> = {
  "switch.plug_power": ["on", { friendly_name: "Plug Power" }],
};
const ENTITIES: Record<string, EntityEntry> = { "switch.plug_power": { device_id: "plug" } };

class FakeStateIcon extends HTMLElement {
  hass: unknown;
  stateObj: unknown;
}
customElements.define("ha-state-icon", FakeStateIcon);

describe("a device's window with Home Assistant's state icon", () => {
  it("gives each row's icon its entity's state", async () => {
    const m = await mount(tabOf([]), STATES);
    const hass = fakeHass(STATES, {
      entities: ENTITIES,
      devices: { plug: { name: "Plug", name_by_user: null } },
    });
    m.card.hass = hass;
    m.card._openDevice("switch.plug_power");
    const icon = find<FakeStateIcon>(m.card, ".devl ha-state-icon");
    expect(icon.stateObj).toBe(hass.states["switch.plug_power"]);
    expect(icon.hass).toBe(hass);
  });
});

describe("a device's window without Home Assistant", () => {
  it("keeps its rows as they were when it is redrawn", async () => {
    const m = await mount(tabOf([]), STATES);
    m.card.hass = fakeHass(STATES, {
      entities: ENTITIES,
      devices: { plug: { name: "Plug", name_by_user: null } },
    });
    m.card._openDevice("switch.plug_power");
    const before = find(m.card, ".devl").innerHTML;
    m.card._hass = undefined;
    for (const draw of m.card._sheetRenders) draw();
    expect(find(m.card, ".devl").innerHTML).toBe(before);
  });
});
