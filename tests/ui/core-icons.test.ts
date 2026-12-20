import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { HassConnection } from "../../src/core/hass.ts";
import { HouseView } from "../../src/ui/card.ts";
import type { HaIcon } from "../../src/ui/types.ts";
import { fakeHass } from "../fixtures/hass.ts";
import { mount, settle } from "../fixtures/card.ts";

/** Home Assistant's ha-icon: it says by `_path` whether its picture loaded. */
class FakeIcon extends HTMLElement implements HaIcon {
  _path?: string = undefined;
  _legacy?: boolean = false;
  icon?: string = undefined;
}

beforeAll(() => {
  customElements.define("ha-icon", FakeIcon);
  customElements.define("ha-state-icon", class extends HTMLElement {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const TABS = { tabs: [{ id: "a", items: [] }] };

describe("an icon or a picture", () => {
  it("is one of the card's own icons, as ui.icons sets it", async () => {
    const { card } = await mount({ ...TABS, ui: { icons: { washer: "mdi:washer" } } });
    expect(card.icons.of("washer")).toBe("mdi:washer");
    expect(card.icons.of("dryer")).toBe("mdi:tumble-dryer");
  });

  it("is drawn by kind: a lamp, a picture, Home Assistant's icon, or the entity's own", async () => {
    const { card } = await mount(TABS);
    const host = (): HTMLElement => document.createElement("div");
    const lamp = host();
    expect(card.icons.item(lamp, "lamp")).toBeNull();
    expect(lamp.querySelector("svg")).not.toBeNull();
    const pic = host();
    expect(card.icons.item(pic, "/local/x.png")).toBeNull();
    expect(pic.querySelector("img.pic")?.getAttribute("src")).toBe("/local/x.png");
    const mdi = host();
    expect(card.icons.item(mdi, "mdi:lamp")).toBeNull();
    expect(mdi.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:lamp");
    const own = host();
    expect(card.icons.item(own, undefined)).toBe(own.querySelector("ha-state-icon"));
  });

  it("draws a curtain picture, an image, or an icon in a colour", async () => {
    const { card } = await mount(TABS);
    const a = document.createElement("div");
    card.icons.draw(a, "shade-open");
    expect(a.querySelector("svg")).not.toBeNull();
    const b = document.createElement("div");
    card.icons.draw(b, "/local/x.png");
    expect(b.querySelector("img")).not.toBeNull();
    const c = document.createElement("div");
    card.icons.draw(c, "mdi:car", "red");
    expect(c.querySelector<HTMLElement>("ha-icon")?.style.color).toBe("red");
    const d = document.createElement("div");
    card.icons.draw(d, "mdi:car");
    expect(d.querySelector<HTMLElement>("ha-icon")?.style.color).toBe("");
  });

  it("shows an entity's picture, else its icon, else the card's, and follows it", async () => {
    const { card, set } = await mount(TABS, {
      "person.anna": ["home", { entity_picture: "/p.jpg" }],
      "sensor.x": ["1", { icon: "mdi:x" }],
    });
    const a = document.createElement("div");
    card.shadowRoot?.append(a);
    card.icons.draw(a, "person.anna");
    expect(a.querySelector(".picent img")?.getAttribute("src")).toBe("/p.jpg");
    const b = document.createElement("div");
    card.shadowRoot?.append(b);
    card.icons.draw(b, "sensor.x");
    expect(b.querySelector(".picent ha-icon")?.getAttribute("icon")).toBe("mdi:x");
    const c = document.createElement("div");
    card.shadowRoot?.append(c);
    card.icons.draw(c, "sensor.none");
    expect(c.querySelector(".picent ha-icon")?.getAttribute("icon")).toBe(
      "mdi:help-circle-outline",
    );
    set({ "person.anna": ["home", { entity_picture: "/q.jpg" }] });
    expect(a.querySelector(".picent img")?.getAttribute("src")).toBe("/q.jpg");
    const kept = b.querySelector(".picent ha-icon");
    card.icons.fill();
    expect(b.querySelector(".picent ha-icon")).toBe(kept);
    // A picture taken off the card is forgotten once it was seen on it.
    a.remove();
    card.icons.fill();
    card.shadowRoot?.append(a);
    set({ "person.anna": ["home", { entity_picture: "/r.jpg" }] });
    expect(a.querySelector(".picent img")?.getAttribute("src")).toBe("/q.jpg");
  });

  it("waits for Home Assistant before it shows an entity's picture", () => {
    const hassless = new HouseView();
    const host = document.createElement("div");
    hassless.icons.draw(host, "sensor.x");
    expect(host.querySelector(".picent")?.childElementCount).toBe(0);
  });

  it("is Home Assistant's icon for a name that is no picture", async () => {
    const { card } = await mount(TABS);
    const host = document.createElement("div");
    card.icons.draw(host, "mdi:car");
    expect(host.querySelector(".pic, .picent")).toBeNull();
    expect(host.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:car");
  });
});

describe("an integration's logo", () => {
  const conn = (send: HassConnection["sendMessagePromise"]): HassConnection => ({
    sendMessagePromise: send,
    subscribeMessage: () => Promise.resolve(() => undefined),
  });

  it("asks for the brands token, then shows the dark logo, else the plain one, else none", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const send = vi.fn(() => Promise.resolve({ token: "t1" }));
    const { card } = await mount(TABS);
    card._hass = fakeHass({}, { connection: conn(send) });
    const host = document.createElement("div");
    card.shadowRoot?.append(host);
    card.icons.draw(host, "brand:hue");
    const img = host.querySelector("img.pic");
    if (!(img instanceof HTMLImageElement)) throw new Error("no logo");
    expect(img.getAttribute("src")).toBeNull();
    await settle();
    expect(img.getAttribute("src")).toBe("/api/brands/integration/hue/dark_icon.png?token=t1");
    img.dispatchEvent(new Event("error"));
    expect(img.getAttribute("src")).toBe("/api/brands/integration/hue/icon.png?token=t1");
    img.dispatchEvent(new Event("error"));
    expect(img.hidden).toBe(true);
    // The same logo again: nothing to do.
    card.icons.brandImg(img);
    expect(img.hidden).toBe(true);
    // The token is asked for again every half hour; the same token draws nothing again.
    send.mockClear();
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(send).toHaveBeenCalledTimes(1);
    await settle();
    expect(card.icons.brandSrc("brand:hue")).toBe(
      "/api/brands/integration/hue/dark_icon.png?token=t1",
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(card.icons.brandSrc("brand:Not A Name")).toBe("");
    // A token Home Assistant refuses later keeps the one it gave.
    card._hass = fakeHass({}, { connection: conn(() => Promise.reject(new Error("again"))) });
    vi.advanceTimersByTime(30 * 60 * 1000);
    await settle();
    expect(card.icons.brandSrc("brand:hue")).toBe(
      "/api/brands/integration/hue/dark_icon.png?token=t1",
    );
    // Without Home Assistant's connection the interval asks nothing.
    send.mockClear();
    card._hass = fakeHass();
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(send).not.toHaveBeenCalled();
    card.remove();
  });

  it("comes from the public brands site when Home Assistant gives no token", async () => {
    const { card } = await mount(TABS);
    card._hass = fakeHass({}, { connection: conn(() => Promise.reject(new Error("old"))) });
    const host = document.createElement("div");
    card.shadowRoot?.append(host);
    card.icons.draw(host, "brand:hue");
    await settle();
    expect(host.querySelector("img")?.getAttribute("src")).toBe(
      "https://brands.home-assistant.io/hue/dark_icon.png",
    );
  });

  it("asks for nothing without a connection, and asks once there is one", async () => {
    const { card } = await mount(TABS);
    expect(card.icons.brandSrc("brand:hue")).toBe("");
    const send = vi.fn(() => Promise.resolve({}));
    card._hass = fakeHass({}, { connection: conn(send) });
    expect(card.icons.brandSrc("brand:hue")).toBe("");
    expect(send).toHaveBeenCalledTimes(1);
    await settle();
    // No token in the answer: still none.
    expect(card.icons.brandSrc("brand:hue")).toBe("");
  });

  it("is drawn as a shape in the colour around it, sized as the picture", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const images: {
      onload: (() => void) | null;
      onerror: (() => void) | null;
      src: string;
      naturalWidth: number;
      naturalHeight: number;
    }[] = [];
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        src = "";
        naturalWidth = 0;
        naturalHeight = 0;
        constructor() {
          images.push(this);
        }
      },
    );
    const { card } = await mount(TABS);
    let token = "t1";
    card._hass = fakeHass({}, { connection: conn(() => Promise.resolve({ token })) });
    card.icons.brandSrc("brand:hue");
    await settle();
    const host = document.createElement("div");
    card.shadowRoot?.append(host);
    card.icons.draw(host, 'tint:/local/a"b.svg');
    const sp = host.querySelector<HTMLElement>(".pic.tint");
    const im = images.at(-1);
    if (!im || !sp) throw new Error("no image");
    im.naturalWidth = 20;
    im.naturalHeight = 10;
    im.onload?.();
    expect(sp.style.aspectRatio).toBe("20 / 10");
    expect(sp.style.maskImage).toBe('url("/local/a%22b.svg")');
    // Asked again with the same picture: nothing is loaded again.
    const before = images.length;
    card.icons.tint(sp);
    expect(images.length).toBe(before);
    const logo = document.createElement("div");
    card.shadowRoot?.append(logo);
    card.icons.draw(logo, "tint:brand:hue");
    const li = images.at(-1);
    li?.onerror?.();
    expect(li?.src).toBe("/api/brands/integration/hue/icon.png?token=t1");
    li?.onerror?.();
    expect(li?.src).toBe("/api/brands/integration/hue/icon.png?token=t1");
    li?.onload?.();
    const shape = logo.querySelector<HTMLElement>(".pic.tint");
    expect(shape?.style.aspectRatio).toBe("");
    // A picture changed while it loaded: the one it was is not used.
    const late = document.createElement("div");
    card.shadowRoot?.append(late);
    card.icons.draw(late, "tint:/local/late.svg");
    const lateSpan = late.querySelector<HTMLElement>(".pic.tint");
    if (lateSpan) lateSpan.dataset.src = "/local/other.svg";
    images.at(-1)?.onload?.();
    expect(lateSpan?.style.maskImage).toBe("");
    // A new token draws the logo's shape again with it.
    token = "t2";
    vi.advanceTimersByTime(30 * 60 * 1000);
    await settle();
    expect(shape?.dataset.src).toBe("/api/brands/integration/hue/dark_icon.png?token=t2");
    const none = document.createElement("span");
    card.icons.tint(none);
    expect(none.dataset.src).toBeUndefined();
    vi.unstubAllGlobals();
  });
});

describe("an icon Home Assistant does not know", () => {
  it("is marked missing after a while, with the card's own icon", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await mount(TABS);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const root = card.shadowRoot;
    const add = async (name: string, path?: string): Promise<HaIcon> => {
      const hi = new FakeIcon();
      hi.setAttribute("icon", name);
      if (path !== undefined) hi._path = path;
      root?.append(hi);
      await vi.advanceTimersByTimeAsync(0);
      return hi;
    };
    const missing = await add("mdi:nothing-like-it");
    const fine = await add("mdi:car", "M0");
    const plain = new FakeIcon();
    plain.icon = "no-colon";
    root?.append(plain);
    const legacy = await add("hass:old");
    legacy._legacy = true;
    vi.advanceTimersByTime(3000);
    expect(missing.dataset.miss).toBeUndefined();
    vi.advanceTimersByTime(5500);
    expect(missing.dataset.miss).toBe("mdi:nothing-like-it");
    expect(missing.getAttribute("icon")).toBe("mdi:image-broken-variant");
    expect(missing.classList.contains("icmiss")).toBe(true);
    expect(fine.dataset.miss).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: icons: no icon called mdi:nothing-like-it; the names are at pictogrammers.com/library/mdi",
    );
    // Checked again within the wait: not yet missing.
    const slow = await add("mdi:slow");
    vi.advanceTimersByTime(3000);
    await add("mdi:other", "M3");
    vi.advanceTimersByTime(3000);
    expect(slow.dataset.miss).toBeUndefined();
    // One that loads after all is no longer waited for.
    slow._path = "M1";
    vi.advanceTimersByTime(5500);
    expect(slow.dataset.miss).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("is told by the picture in its shadow, and only by Home Assistant's own icon", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await mount(TABS);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const hi = new FakeIcon();
    hi.setAttribute("icon", "mdi:a");
    const shadow = hi.attachShadow({ mode: "open" });
    const svg = document.createElement("ha-svg-icon") as HTMLElement & { path?: string };
    svg.path = "M2";
    shadow.append(svg);
    card.shadowRoot?.append(hi);
    const other = document.createElement("ha-icon-like");
    other.setAttribute("icon", "mdi:b");
    card.shadowRoot?.append(other);
    await vi.advanceTimersByTimeAsync(0);
    vi.advanceTimersByTime(20000);
    expect(hi.dataset.miss).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});
