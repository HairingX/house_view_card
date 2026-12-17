import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";

customElements.define("ha-icon", class extends HTMLElement {});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const TABS = [
  { id: "a", name: "Alpha", icon: "mdi:home", items: [] },
  { id: "b", name: "Beta", items: [] },
];

describe("the card's tabs with Home Assistant's icons", () => {
  it("shows an icon and the name beside it where the YAML asks for both", async () => {
    const { card } = await mount({ tabs: TABS, ui: { tabs: { display: "icon_text" } } });
    const [a, b] = card._modeBtns.map(([, mb]) => mb);
    expect(a?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:home");
    expect(a?.querySelector(".lbl")?.textContent).toBe("Alpha");
    expect(b?.querySelector("ha-icon")).toBeNull();
    expect(b?.querySelector(".lbl")?.textContent).toBe("Beta");
  });

  it("shows only the icon by default, and a name for a tab without one", async () => {
    const { card } = await mount({ tabs: TABS });
    const [a, b] = card._modeBtns.map(([, mb]) => mb);
    expect(a?.querySelector("ha-icon")).not.toBeNull();
    expect(a?.querySelector(".lbl")).toBeNull();
    expect(b?.querySelector(".lbl")?.textContent).toBe("Beta");
  });

  it("shows only the name where the YAML asks for text", async () => {
    const { card } = await mount({ tabs: TABS, ui: { tabs: { display: "text" } } });
    const a = card._modeBtns[0]?.[1];
    expect(a?.querySelector("ha-icon")).toBeNull();
    expect(a?.querySelector(".lbl")?.textContent).toBe("Alpha");
  });
});

describe("a card built without tabs", () => {
  it("picks no tab", async () => {
    const { card } = await mount({ tabs: TABS });
    const set = vi.spyOn(card, "_setMode");
    card._config = { ...card._config, tabs: [] };
    card._build();
    expect(set).not.toHaveBeenCalled();
  });
});

describe("a light on a flat plan without an entity", () => {
  it("gets a soft glow all the same", async () => {
    const { card } = await mount({
      tabs: [{ id: "a", name: "A", items: [{ type: "light", at: [0.5, 0.5] }] }],
    });
    expect(card._softGlows).toHaveLength(1);
  });
});
