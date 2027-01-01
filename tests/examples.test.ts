import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "js-yaml";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "./fixtures/card.ts";
import { HOUSE } from "../src/config/house-schema.ts";
import { readManifest } from "../src/config/manifest.ts";
import { issueText, unknownKeys } from "../src/config/schema.ts";

/** The tests run from the repository's root. */
const read = (name: string): string => readFileSync(join("docs/examples/flat", name), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("the card's own options", () => {
  it("name a cover's old room as cover_room, worked out from its entity, and any other's as room_view", () => {
    const at = (it: Record<string, unknown>): string[] =>
      unknownKeys({ tabs: [{ id: "a", items: [it] }] }, HOUSE).map(issueText);
    expect(at({ entity: "cover.den", at: [0, 0], room: "den" })).toEqual([
      "tabs[0].items[0]: room is now called cover_room",
    ]);
    expect(at({ entity: "light.den", at: [0, 0], room: "den" })).toEqual([
      "tabs[0].items[0]: room is now called room_view",
    ]);
  });
});

describe("the flat example in the docs", () => {
  it("uses only options the card knows", () => {
    expect(unknownKeys(load(read("house.yaml")), HOUSE).map(issueText)).toEqual([]);
  });

  it("has a manifest the card reads, with the size of its picture", () => {
    const m = readManifest(JSON.parse(read("manifest.json")), "manifest.json");
    expect(m).toMatchObject({ day: "floorplan.svg", width: 1000, height: 700, north: 0 });
    expect(read("floorplan.svg")).toContain('viewBox="0 0 1000 700"');
  });

  it("is pictured in the README, which HACS asks for", () => {
    const picture = /!\[[^\]]+\]\(([^)]+)\)/.exec(readFileSync("README.md", "utf8"))?.[1];
    expect(picture).toBe("docs/examples/flat/card.png");
    expect(existsSync("docs/examples/flat/card.png")).toBe(true);
  });

  it("is drawn by the card, every tab and marker it names", async () => {
    const house = load(read("house.yaml")) as Record<string, unknown>;
    const { card } = await mount(
      { ...house, background: { manifest: "/local/m.json" } },
      { "light.kitchen": "on", "binary_sensor.front_door": "on" },
      JSON.parse(read("manifest.json")),
    );
    expect(card.shadowRoot?.querySelector("ha-card")).not.toBeNull();
    expect(card._config.tabs.map((t) => t.id)).toEqual(["home", "lights", "covers"]);
    expect(card.shadowRoot?.querySelector(".cfgnote")).toBeNull();
    expect(card.markers.entities.length).toBeGreaterThan(0);
  });
});
