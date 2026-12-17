import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { find, tabOf } from "../fixtures/markers.ts";

customElements.define("ha-icon", class extends HTMLElement {});

const PUMP = { entity: "switch.pump", name: "Pump running", critical: true, at: [0.2, 0.2] };
const STATES: Record<string, StateSpec> = { "switch.pump": "on" };

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the warnings with Home Assistant's icons", () => {
  it("draws the badge and the pin with an icon instead of a mark", async () => {
    const m = await mount(
      {
        ...tabOf([{ type: "entity", entity: "switch.pump", at: [0.3, 0.3] }]),
        warnings: { rules: [PUMP] },
      },
      STATES,
    );
    m.card._compact = true;
    m.card._warnKey = undefined;
    m.card._renderWarnings();
    const badge = find(m.card, ".wbadge");
    expect(badge.querySelector("ha-icon")).not.toBeNull();
    expect(badge.textContent).toBe("1");
    const pin = find(m.card, ".wpin");
    expect(pin.querySelector("ha-icon")).not.toBeNull();
    expect(pin.textContent).toBe("");
  });
});
