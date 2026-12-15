import { describe, expect, it } from "vitest";
import { HouseViewCard } from "../../src/ui/card.ts";
import { mount } from "../fixtures/card.ts";

const TABS = { tabs: [{ id: "a", items: [] }] };

describe("an icon without Home Assistant's icon elements", () => {
  it("is the card's own drawing of the kind asked, or a ceiling lamp", async () => {
    const { card } = await mount(TABS);
    const a = document.createElement("div");
    expect(card._iconEl(a, "mdi:car", "outdoor")).toBeNull();
    expect(a.querySelector("svg")).not.toBeNull();
    const b = document.createElement("div");
    expect(card._iconEl(b, "mdi:car")).toBeNull();
    expect(b.querySelectorAll("svg")).toHaveLength(1);
    expect(b.innerHTML).not.toBe(a.innerHTML);
    const c = document.createElement("div");
    card._icon(c, "mdi:car");
    expect(c.children).toHaveLength(0);
  });

  it("is looked for nowhere on a card not yet built", () => {
    const card = new HouseViewCard();
    card._fillBrands();
    expect(card.shadowRoot).toBeNull();
  });

  it("shows the card's own icon for a picture whose entity is not named", async () => {
    const { card } = await mount(TABS);
    const sp = document.createElement("span");
    card.shadowRoot?.append(sp);
    card._picEls = new Set([sp]);
    card._fillPics();
    expect(sp.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:help-circle-outline");
  });
});
