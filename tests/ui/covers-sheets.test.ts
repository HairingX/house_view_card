import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { HouseView } from "../../src/ui/card.ts";

const TABS = { tabs: [{ id: "a", name: "A", items: [] }] };

function pointer(type: string, init: PointerEventInit = {}): PointerEvent {
  return new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the card's own windows", () => {
  it("open with a title and a body, and close with ×, a tap beside them, or another window", async () => {
    const { card } = await mount(TABS);
    const body = card.windows.open("Kitchen", "a:1");
    body.textContent = "inside";
    const sh = card.windows.el;
    expect(sh?.querySelector("h3 span")?.textContent).toBe("Kitchen");
    expect(sh?.querySelector(".bk")).toBeNull();
    expect(card.windows.key).toBe("a:1");
    sh?.querySelector<HTMLButtonElement>(".x")?.click();
    expect(card.windows.el).toBeNull();
    expect(sh?.isConnected).toBe(false);

    card.windows.open("Kitchen");
    const again = card.windows.el;
    again?.querySelector(".box")?.dispatchEvent(pointer("pointerdown"));
    expect(card.windows.el).toBe(again);
    again?.dispatchEvent(pointer("pointerdown"));
    expect(card.windows.el).toBeNull();
    expect(card.windows.key).toBeNull();
  });

  it("redraw their parts in place", async () => {
    const { card } = await mount(TABS);
    card.windows.open("Kitchen", "k");
    const f = vi.fn();
    card.windows.onRedraw(f);
    card.windows.redraw();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("scroll below their header, and stay at their end while they redraw", async () => {
    const { card } = await mount(TABS);
    const body = card.windows.open("Kitchen", "k");
    expect(body.closest("h3")).toBeNull();
    expect(body.parentElement?.querySelector(":scope > h3 .x")).not.toBeNull();
    let height = 500;
    Object.defineProperty(body, "scrollHeight", { configurable: true, get: () => height });
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 });
    body.scrollTop = 300;
    card.windows.onRedraw(() => {
      height = 600;
    });
    card.windows.redraw();
    expect(body.scrollTop).toBe(400);
  });

  it("keep the way back to the window they were opened from", async () => {
    const { card } = await mount(TABS);
    const open = vi.spyOn(card.address, "open").mockImplementation(() => undefined);
    card.windows.open("Room", "room:1");
    card.windows.drill();
    card.windows.open("Lamp", "lamp:1");
    expect(card.windows.stack).toEqual(["room:1"]);
    card.windows.el?.querySelector<HTMLButtonElement>(".bk")?.click();
    expect(open).toHaveBeenCalledWith("room:1");
  });

  it("go back through the browser's history when the card put the window there", async () => {
    const { card } = await mount(TABS);
    const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
    const open = vi.spyOn(card.address, "open").mockImplementation(() => undefined);
    card.windows.open("Room", "room:1");
    card.windows.drill();
    card.windows.open("Lamp", "lamp:1");
    history.replaceState({ hv: true }, "");
    card.windows.el?.querySelector<HTMLButtonElement>(".bk")?.click();
    expect(back).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("step back when the window it came from opens again, and stay when the same one opens again", async () => {
    const { card } = await mount(TABS);
    card.windows.open("Room", "room:1");
    card.windows.drill();
    card.windows.open("Lamp", "lamp:1");
    card.windows.open("Room", "room:1");
    expect(card.windows.stack).toEqual([]);
    card.windows.drill();
    card.windows.open("Lamp", "lamp:1");
    card.windows.open("Lamp", "lamp:1");
    expect(card.windows.stack).toEqual(["room:1"]);
    card.windows.drill();
    card.windows.open("Lamp", "lamp:1");
    expect(card.windows.stack).toEqual(["room:1"]);
    card.windows.open("Other", "other");
    expect(card.windows.stack).toEqual([]);
  });

  it("keep no way back to a window drilled from when none was open", async () => {
    const { card } = await mount(TABS);
    card.windows.drill();
    card.windows.open("Lamp");
    expect(card.windows.stack).toEqual([]);
    expect(card.windows.el?.querySelector(".bk")).toBeNull();
    expect(card.windows.key).toBeNull();
  });

  it("close also before the card is built", () => {
    const fresh = new HouseView();
    expect(() => {
      fresh.windows.close();
    }).not.toThrow();
  });
});
