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

describe("the Music link when nothing changed", () => {
  it("keeps its markup when Home Assistant sends the same music again", async () => {
    const { card, set } = await mount({ tabs: TABS, music: MUSIC }, house());
    const a = card.shadowRoot?.querySelector<HTMLButtonElement>(".mlink");
    const label = a?.getAttribute("aria-label");
    a?.setAttribute("aria-label", "kept");
    set({});
    await settle();
    expect(a?.getAttribute("aria-label")).toBe("kept");
    expect(label).toBe("Music, nothing playing. Opens the Music page");
  });

  it("still updates the label when parts of the link are gone", async () => {
    const { card, set } = await mount({ tabs: TABS, music: MUSIC }, house());
    const a = card.shadowRoot?.querySelector<HTMLButtonElement>(".mlink");
    a?.querySelector("small")?.remove();
    a?.querySelector(".mav")?.remove();
    a?.querySelector(".mcnt")?.remove();
    set({ [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("A", "3") }] });
    await settle();
    expect(a?.getAttribute("aria-label")).toBe("Music, 1 playing: Alex. Opens the Music page");
  });

  it("names three people with commas and an and", async () => {
    const { card } = await mount(
      {
        tabs: TABS,
        music: { ...MUSIC, people: [...MUSIC.people, { person: "person.kim", sonos_account: 7 }] },
      },
      {
        ...house(),
        "person.kim": ["home", { friendly_name: "Kim" }],
        [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("A", "3") }],
        [LOUNGE]: ["playing", { ...room("Lounge")[1], ...song("B", "5") }],
        [PORCH]: ["playing", { ...room("Porch")[1], ...song("C", "7") }],
      },
    );
    const a = card.shadowRoot?.querySelector<HTMLButtonElement>(".mlink");
    expect(a?.getAttribute("aria-label")).toContain("Alex, Sam and Kim");
  });
});
