import { describe, expect, it } from "vitest";
import { mount } from "../fixtures/card.ts";

describe("the card", () => {
  it("builds the house with a tab's markers", async () => {
    const { card } = await mount(
      {
        tabs: [
          {
            id: "lights",
            name: "Lights",
            items: [{ type: "light", entity: "light.a", at: [0.5, 0.5] }],
          },
        ],
      },
      { "light.a": ["on", { friendly_name: "Lamp" }] },
    );
    const b = card.shadowRoot?.querySelector(".it");
    expect(b?.getAttribute("aria-label")).toBe("Lamp");
    expect(b?.classList.contains("on")).toBe(true);
  });
});
