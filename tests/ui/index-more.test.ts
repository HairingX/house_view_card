import { describe, expect, it, vi } from "vitest";
import "../../src/index.ts";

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
