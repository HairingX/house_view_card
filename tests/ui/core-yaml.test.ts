import { afterEach, describe, expect, it, vi } from "vitest";
import { serve, settle } from "../fixtures/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import { HouseViewCard } from "../../src/ui/card.ts";

// A YAML reader that throws what is no error.
vi.mock("js-yaml", () => ({
  load: () => {
    const thrown: unknown = "unreadable";
    throw thrown;
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("a configuration file the YAML reader cannot read", () => {
  it("shows what the reader threw when it is no error", async () => {
    serve({ "/local/house.yaml": "a: 1\n" });
    const card = new HouseViewCard();
    card.setConfig({ config: "/local/house.yaml" });
    card.hass = fakeHass();
    await settle();
    expect(card.querySelector("ha-card div")?.textContent).toBe(
      "house-view-card: /local/house.yaml: unreadable",
    );
  });
});
