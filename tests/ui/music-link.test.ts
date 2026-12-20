import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle } from "../fixtures/card.ts";
import {
  ALEX,
  KITCHEN,
  LOUNGE,
  PORCH,
  SAM,
  SP_ALEX,
  house,
  room,
  song,
} from "../fixtures/music.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const TABS = [{ id: "lights", name: "Lights", items: [] }];
const MUSIC = {
  path: "music",
  rooms: [KITCHEN, LOUNGE, PORCH],
  people: [
    { person: ALEX, spotify: SP_ALEX, sonos_account: 3 },
    { person: SAM, sonos_account: 5 },
  ],
};

function states(playing: Readonly<Record<string, readonly [string, Record<string, unknown>]>>) {
  const h = house();
  return { ...h, ...playing };
}

describe("the Music link", () => {
  it("says nothing plays, and opens the Music page", async () => {
    const { card } = await mount({ tabs: TABS, music: MUSIC }, states({}));
    const a = card.shadowRoot?.querySelector<HTMLButtonElement>(".mlink");
    expect(a?.getAttribute("aria-label")).toBe("Music, nothing playing. Opens the Music page");
    expect(a?.querySelector("small")?.textContent).toBe("Nothing playing");
    expect(a?.classList.contains("none")).toBe(true);
    history.replaceState(null, "", "/dash/house");
    a?.click();
    expect(location.pathname).toBe("/dash/music");
  });

  it("says how many places play and whose music it is", async () => {
    const { card, set } = await mount(
      { tabs: TABS, music: MUSIC },
      states({
        [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("A", "3") }],
        [LOUNGE]: ["playing", { ...room("Lounge")[1], ...song("B", "5") }],
      }),
    );
    const a = card.shadowRoot?.querySelector<HTMLButtonElement>(".mlink");
    expect(a?.getAttribute("aria-label")).toBe(
      "Music, 2 playing: Alex and Sam. Opens the Music page",
    );
    expect(a?.querySelector(".mcnt")?.textContent).toBe("2");
    expect(a?.querySelector(".mav")?.textContent).toBe("A");
    expect(a?.querySelector(".mav img")?.getAttribute("src")).toBe("/sam.png");
    set({
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("A", "3") }],
      [LOUNGE]: ["playing", { ...room("Lounge")[1], ...song("B", "5") }],
      [PORCH]: ["playing", { ...room("Porch")[1], ...song("C", "3") }],
      "person.sam": ["home", { friendly_name: "Sam", entity_picture: "/sam.png" }],
    });
    await settle();
    expect(a?.querySelector(".mav img")?.getAttribute("src")).toBe("/sam.png");
    set({ [LOUNGE]: room("Lounge") });
    await settle();
    expect(a?.getAttribute("aria-label")).toBe("Music, 1 playing: Alex. Opens the Music page");
  });

  it("is no link without a path to the Music page", async () => {
    const { card } = await mount({ tabs: TABS, music: { rooms: [KITCHEN] } }, states({}));
    expect(card.shadowRoot?.querySelector(".mlink")).toBeNull();
  });
});
