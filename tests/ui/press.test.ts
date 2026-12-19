import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { answer, press } from "../../src/ui/press.ts";

const TABS = { tabs: [{ id: "a", name: "A", items: [] }] };

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return DOMRect.fromRect({ x: left, y: top, width, height });
}

function pointer(type: string, init: PointerEventInit = {}): PointerEvent {
  return new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a press that answers a tap", () => {
  it("does nothing on an element that is not in the page", async () => {
    const { card } = await mount(TABS);
    const b = document.createElement("button");
    answer(card, b);
    answer(card, null);
    expect(b.querySelector(".ripw")).toBeNull();
  });

  it("ripples from where the finger touched, lights the edge, and fades", async () => {
    const { card } = await mount(TABS);
    vi.useFakeTimers();
    const b = document.createElement("button");
    b.style.position = "static";
    card._ui.appendChild(b);
    vi.spyOn(b, "getBoundingClientRect").mockReturnValue(rect(100, 100, 40, 20));
    card._pdown = { x: 110, y: 105, t: Date.now() };
    answer(card, b);
    const d = b.querySelector<HTMLElement>(".ripw .rip");
    const R = Math.hypot(30, 15);
    expect(parseFloat(d?.style.left ?? "")).toBeCloseTo(10 - R, 4);
    expect(parseFloat(d?.style.top ?? "")).toBeCloseTo(5 - R, 4);
    expect(b.style.position).toBe("relative");
    expect(b.classList.contains("ok")).toBe(true);
    vi.advanceTimersByTime(800);
    expect(b.querySelector(".ripw")).toBeNull();
    expect(b.classList.contains("ok")).toBe(false);
  });

  it("ripples from the middle when the finger was elsewhere or long ago", async () => {
    const { card } = await mount(TABS);
    const b = document.createElement("div");
    b.style.position = "absolute";
    card._ui.appendChild(b);
    vi.spyOn(b, "getBoundingClientRect").mockReturnValue(rect(100, 100, 40, 20));
    const R = Math.hypot(20, 10);
    for (const p of [
      undefined,
      { x: 110, y: 105, t: Date.now() - 2000 },
      { x: 90, y: 105, t: Date.now() },
      { x: 150, y: 105, t: Date.now() },
      { x: 110, y: 90, t: Date.now() },
      { x: 110, y: 130, t: Date.now() },
    ]) {
      card._pdown = p;
      b.replaceChildren();
      answer(card, b);
      expect(parseFloat(b.querySelector<HTMLElement>(".rip")?.style.left ?? "")).toBeCloseTo(
        20 - R,
        4,
      );
    }
    expect(b.style.position).toBe("absolute");
  });

  it("ripples on a drawing too", async () => {
    const { card } = await mount(TABS);
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    card._ui.appendChild(s);
    answer(card, s);
    expect(s.querySelector(".ripw")).not.toBeNull();
  });
});

describe("a tap or a hold", () => {
  async function held() {
    const { card } = await mount(TABS);
    const el = document.createElement("button");
    card._ui.appendChild(el);
    const tap = vi.fn();
    const hold = vi.fn();
    press(card, el, tap, hold);
    return { card, el, tap, hold };
  }

  it("is a tap when the finger lifts at once, and keeps the click from opening anything under it", async () => {
    const { card, el, tap, hold } = await held();
    vi.useFakeTimers();
    el.dispatchEvent(pointer("pointerdown"));
    const up = pointer("pointerup", { clientX: 5, clientY: 6 });
    el.dispatchEvent(up);
    expect(tap).toHaveBeenCalledTimes(1);
    expect(up.defaultPrevented).toBe(true);
    expect(card._ghost).toMatchObject({ x: 5, y: 6 });
    vi.advanceTimersByTime(1000);
    expect(hold).not.toHaveBeenCalled();
  });

  it("is a hold after half a second, and then no tap", async () => {
    const { el, tap, hold } = await held();
    vi.useFakeTimers();
    el.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(500);
    expect(hold).toHaveBeenCalledTimes(1);
    el.dispatchEvent(pointer("pointerup"));
    expect(tap).not.toHaveBeenCalled();
  });

  it("is neither when the finger leaves or is cancelled, or lifts without going down", async () => {
    const { el, tap, hold } = await held();
    vi.useFakeTimers();
    el.dispatchEvent(pointer("pointerup"));
    for (const end of ["pointerleave", "pointercancel"]) {
      el.dispatchEvent(pointer("pointerdown"));
      el.dispatchEvent(pointer(end));
      el.dispatchEvent(pointer("pointerup"));
    }
    vi.advanceTimersByTime(1000);
    expect(tap).not.toHaveBeenCalled();
    expect(hold).not.toHaveBeenCalled();
  });

  it("ends when the finger lifts anywhere, also on what was drawn anew under it", async () => {
    const { el, hold } = await held();
    vi.useFakeTimers();
    for (const end of ["pointerup", "pointercancel"]) {
      el.dispatchEvent(pointer("pointerdown"));
      window.dispatchEvent(pointer(end));
      vi.advanceTimersByTime(1000);
    }
    expect(hold).not.toHaveBeenCalled();
  });

  it("opens no menu of the browser", async () => {
    const { el } = await held();
    const e = new MouseEvent("contextmenu", { cancelable: true });
    el.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
});
