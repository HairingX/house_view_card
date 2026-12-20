import { afterEach, describe, expect, it, vi } from "vitest";
import { open } from "../fixtures/windows.ts";
import { registerParts } from "../../src/ui/windows.ts";
import { pickSvg } from "../../src/ui/windows/kit.ts";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a window with a hero of the card's own", () => {
  it("draws the hero in its own element", async () => {
    registerParts({
      heroes: {
        mine: (_c, el) => {
          el.textContent = "mine";
          return undefined;
        },
      },
    });
    const { all } = await open({ w: { hero: { type: "mine" } } });
    expect(all(".wb").map((e) => e.textContent)).toEqual(["mine"]);
  });
});

describe("the SVG finder", () => {
  it("finds an element of a drawing by its selector", () => {
    const root = document.createElement("div");
    root.innerHTML = `<svg><g class="x"></g></svg>`;
    expect(pickSvg(root, ".x")).toBe(root.querySelector(".x"));
  });
});
