import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, type Mounted } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import type { WasteItem } from "../../src/config/card.ts";
import { tabOf } from "../fixtures/markers.ts";

class FakeStateIcon extends HTMLElement {
  hass: unknown;
  stateObj: unknown;
}
customElements.define("ha-icon", class extends HTMLElement {});
customElements.define("ha-state-icon", FakeStateIcon);

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const BINS = {
  type: "waste",
  at: [0.5, 0.5],
  bins: [
    { entity: "sensor.bin_a", icon: "mdi:trash-can", color: "red" },
    { entity: "sensor.bin_b", icon: "mdi:trash-can" },
    { entity: "sensor.bin_c", icon: "mdi:trash-can" },
    { entity: "sensor.bin_d" },
  ],
};

const STATES: Record<string, StateSpec> = {
  "sensor.bin_a": ["1", { friendly_name: "Bin a" }],
  "sensor.bin_b": ["1", { friendly_name: "Bin b", entity_picture: "/local/b.png" }],
  "sensor.bin_c": ["1", { friendly_name: "Bin c", entity_picture: "/local/c.png" }],
  "sensor.bin_d": ["1", { friendly_name: "Bin d" }],
};

/** The waste item the card built from the YAML. */
function item(card: Mounted["card"]): WasteItem {
  const it = card._wastes[0]?.it;
  if (!it) throw new Error("no waste item");
  return it;
}

describe("a bin's icon", () => {
  it("is the bin's own icon in its colour, a picture only where the chip is not small", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const bins = m.card._wasteBins(item(m.card));
    const host = (i: number, chip: boolean): HTMLElement => {
      const el = document.createElement("div");
      const b = bins[i];
      if (b) m.card._binIcon(el, b, chip);
      return el;
    };
    const a = host(0, false).querySelector<HTMLElement>("ha-icon");
    expect(a?.getAttribute("icon")).toBe("mdi:trash-can");
    expect(a?.style.color).toBe("red");
    expect(host(1, true).querySelector<HTMLElement>("ha-icon")?.style.color).toBe("");
    expect(host(2, false).querySelector("img")?.getAttribute("src")).toBe("/local/c.png");
  });

  it("is Home Assistant's icon of the entity when there is no icon or picture", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const el = document.createElement("div");
    const d = m.card._wasteBins(item(m.card))[3];
    if (d) m.card._binIcon(el, d, false);
    const si = el.querySelector<FakeStateIcon>("ha-state-icon");
    expect(si?.stateObj).toBe(d?.s);
    expect(si?.hass).toBe(m.card._hass);
  });
});
