import { describe, expect, it } from "vitest";
import { mount } from "../fixtures/card.ts";

const TABS = { tabs: [{ id: "a", items: [] }] };

describe("an icon without Home Assistant's icon elements", () => {
  it("is the card's own drawing of the kind asked, or a ceiling lamp", async () => {
    const { card } = await mount(TABS);
    const a = document.createElement("div");
    expect(card.icons.item(a, "mdi:car", "outdoor")).toBeNull();
    expect(a.querySelector("svg")).not.toBeNull();
    const b = document.createElement("div");
    expect(card.icons.item(b, "mdi:car")).toBeNull();
    expect(b.querySelectorAll("svg")).toHaveLength(1);
    expect(b.innerHTML).not.toBe(a.innerHTML);
    const c = document.createElement("div");
    card.icons.draw(c, "mdi:car");
    expect(c.children).toHaveLength(0);
  });
});
