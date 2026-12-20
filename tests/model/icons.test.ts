import { describe, expect, it } from "vitest";
import { brandName, brandUrl, picKind, plainLogo } from "../../src/model/icons.ts";

describe("picKind", () => {
  it("reads images by their address", () => {
    expect(picKind("/local/a.png")).toBe("url");
    expect(picKind("https://example.com/a.png")).toBe("url");
    expect(picKind("http://example.com/a.png")).toBe("url");
    expect(picKind("data:image/png;base64,AAAA")).toBe("url");
  });

  it("reads a tinted picture only with a picture after tint:", () => {
    expect(picKind("tint:/local/logo.svg")).toBe("tint");
    expect(picKind("tint:")).toBe("icon");
  });

  it("reads an integration's logo", () => {
    expect(picKind("brand:example")).toBe("brand");
  });

  it("reads an entity's picture", () => {
    expect(picKind("image.front_door")).toBe("entity");
    expect(picKind("Image.Front")).toBe("icon");
  });

  it("reads anything else, and nothing, as an icon", () => {
    expect(picKind("mdi:lamp")).toBe("icon");
    expect(picKind(undefined)).toBe("icon");
    expect(picKind("")).toBe("icon");
    expect(picKind(42)).toBe("icon");
  });
});

describe("brandName", () => {
  it("names the integration", () => {
    expect(brandName("brand:example_one")).toBe("example_one");
  });

  it("is null for what is no logo", () => {
    expect(brandName("brand:")).toBeNull();
    expect(brandName("mdi:lamp")).toBeNull();
    expect(brandName(undefined)).toBeNull();
  });
});

describe("brandUrl", () => {
  it("asks Home Assistant's brands API with its token", () => {
    expect(brandUrl("example", "a b")).toBe(
      "/api/brands/integration/example/dark_icon.png?token=a%20b",
    );
  });

  it("asks the public brands site without the API", () => {
    expect(brandUrl("example", false)).toBe(
      "https://brands.home-assistant.io/example/dark_icon.png",
    );
  });
});

describe("plainLogo", () => {
  it("drops the dark background's logo for the plain one", () => {
    expect(plainLogo("/x/example/dark_icon.png")).toBe("/x/example/icon.png");
  });
});
