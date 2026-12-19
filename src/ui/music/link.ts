/**
 * The Music link beside the tab bar: what plays and whose it is; a tap opens the Music page.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { musicModel, musicPath } from "../../model/music.ts";
import type { HouseView } from "../card.ts";
import type { MusicMemory } from "./page.ts";
import { paint } from "../lit.ts";
import { icon } from "./icons.ts";

/** The Music link beside the tab bar, when the configuration has a Music page. */
export class MusicLink {
  readonly #house: HouseView;
  #link: HTMLButtonElement | undefined;
  #key: string | undefined;
  #memory: MusicMemory = {};

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Builds the link, and the row it shares with the tab bar. */
  build(): void {
    const h = this.#house;
    const mu = h._config.music;
    const path = mu?.path;
    if (!path) return;
    const nav = document.createElement("div");
    nav.className = "navrow";
    h._place(nav, h._config.ui.tabs.position);
    // the tab bar sits in the row now
    const st = h._modes.style;
    st.top = st.bottom = st.left = st.right = st.translate = "";
    const a = document.createElement("button");
    a.type = "button";
    a.className = "mlink";
    paint(
      a,
      html`<span class="mi">${icon("music", 30)}</span><span class="mtx"><b>Music</b><small></small></span><span class="mav"></span><span class="mch">${icon("chevron", 24)}</span><span class="mcnt"></span>`,
    );
    a.addEventListener("click", () => {
      history.pushState(null, "", musicPath(path, location.pathname));
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    });
    nav.append(h._modes, a);
    h._nav = nav;
    this.#link = a;
    this.#key = undefined;
    this.#memory = {};
  }

  /** Shows what plays now and whose it is. */
  render(): void {
    const a = this.#link;
    const hass = this.#house._hass;
    const mu = this.#house._config.music;
    if (!a || !hass || !mu) return;
    const md = musicModel(hass, mu, this.#memory);
    const n = md.count;
    const ppl = md.avatars;
    const key = JSON.stringify([n, ppl.map((p) => [p.name, p.pic])]);
    if (key === this.#key) return;
    this.#key = key;
    const small = a.querySelector("small");
    const mav = a.querySelector(".mav");
    const cnt = a.querySelector(".mcnt");
    if (small) paint(small, n ? html`${icon("eq", 16)}${n} playing` : "Nothing playing");
    if (mav)
      paint(
        mav,
        ppl
          .slice(0, 3)
          .map((p) => (p.pic ? html`<img src="${p.pic}" alt="">` : html`<span>${p.ini}</span>`)),
      );
    if (cnt) cnt.textContent = n ? String(n) : "";
    a.classList.toggle("none", !n);
    const names = ppl.map((p) => p.name);
    const who =
      names.length > 1
        ? `${names.slice(0, -1).join(", ")} and ${names.slice(-1).join("")}`
        : names.join("");
    a.setAttribute(
      "aria-label",
      `Music, ${n ? `${String(n)} playing` : "nothing playing"}${who ? `: ${who}` : ""}. Opens the Music page`,
    );
    a.title = "Music";
  }
}
