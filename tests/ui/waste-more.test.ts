import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, type Mounted } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { findAll, tabOf } from "../fixtures/markers.ts";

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

/** The window of the bins, opened: its row of a bin, by the bin's name. */
function rows(card: Mounted["card"]): (name: string) => HTMLElement {
  const it = card.waste.chips[0]?.it;
  if (!it) throw new Error("no waste item");
  card.waste.open(it);
  return (name) => {
    const r = findAll(card, ".bins .row2").find(
      (x) => x.querySelector(".nm span")?.textContent === name,
    );
    if (!r) throw new Error(`no row ${name}`);
    return r;
  };
}

describe("a bin's icon", () => {
  it("is the bin's own icon in its colour, a picture only where the chip is not small", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    m.card.waste.render();
    const chip = findAll(m.card, ".waste .icons .bin");
    expect(chip[1]?.querySelector("img")).toBeNull();
    expect(chip[1]?.querySelector<HTMLElement>("ha-icon")?.style.color).toBe("");
    const row = rows(m.card);
    const a = row("a").querySelector<HTMLElement>(".bin ha-icon");
    expect(a?.getAttribute("icon")).toBe("mdi:trash-can");
    expect(a?.style.color).toBe("red");
    expect(row("c").querySelector(".bin img")?.getAttribute("src")).toBe("/local/c.png");
  });

  it("is Home Assistant's icon of the entity when there is no icon or picture", async () => {
    const m = await mount(tabOf([BINS]), STATES);
    const si = rows(m.card)("d").querySelector<FakeStateIcon>(".bin ha-state-icon");
    expect(si?.stateObj).toBe(m.card._hass?.states["sensor.bin_d"]);
    expect(si?.hass).toBe(m.card._hass);
  });
});
