import { describe, expect, it, vi } from "vitest";
import "../../src/index.ts";
import { HouseViewCard } from "../../src/ui/card.ts";

describe("the card's bundle", () => {
  it("leaves the registry alone when the card is already defined", async () => {
    const before = customElements.get("house-view-card");
    const offered = window.customCards?.length;
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.resetModules();
    await import("../../src/index.ts");
    expect(customElements.get("house-view-card")).toBe(before);
    expect(window.customCards?.length).toBe(offered);
    expect(info).not.toHaveBeenCalled();
    info.mockRestore();
  });
});

describe("the card picker and editor", () => {
  it("offers the card in the picker with a link to its documentation and no live preview", () => {
    const entry = window.customCards?.find((c) => c.type === "house-view-card");
    expect(entry).toEqual({
      type: "house-view-card",
      name: "House view",
      description: "A picture of your house with live, configurable layers",
      preview: false,
      documentationURL:
        "https://github.com/HairingX/house_view_card/blob/main/docs/configuration.md",
    });
  });

  it("starts a new card with the documented path to its configuration file", () => {
    expect(HouseViewCard.getStubConfig()).toEqual({ config: "/local/house3d/house.yaml" });
  });

  it("edits the path to the configuration file in a form", () => {
    const form = HouseViewCard.getConfigForm();
    expect(form.schema).toEqual([{ name: "config", required: true, selector: { text: {} } }]);
    expect(form.computeLabel({ name: "config" })).toBe("Configuration file");
    expect(form.computeLabel({ name: "other" })).toBeUndefined();
    expect(form.computeHelper({ name: "config" })).toBe(
      "The card's YAML file, such as /local/house3d/house.yaml",
    );
    expect(form.computeHelper({ name: "other" })).toBeUndefined();
  });

  it("leaves a configuration with more than the file to the YAML editor", () => {
    const form = HouseViewCard.getConfigForm();
    expect(() => {
      form.assertConfig({ type: "custom:house-view-card", config: "/local/h.yaml" });
    }).not.toThrow();
    expect(() => {
      form.assertConfig({ type: "custom:house-view-card", config: "/local/h.yaml", page: "music" });
    }).toThrow("page is edited in YAML");
  });
});
