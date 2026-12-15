/**
 * The Music link beside the tab bar: what plays and whose it is; a tap opens the Music page.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { musicModel, musicPath } from "../../model/music.ts";
import { HouseViewCard } from "../card.ts";
import { paint } from "../lit.ts";
import { icon } from "./icons.ts";

const methods: Pick<HouseViewCard, "_buildMusicLink" | "_renderMusicLink"> &
  ThisType<HouseViewCard> = {
  _buildMusicLink() {
    const mu = this._config.music;
    const path = mu?.path;
    if (!path) return;
    const nav = document.createElement("div");
    nav.className = "navrow";
    this._place(nav, this._config.ui.tabs.position);
    // the tab bar sits in the row now
    const st = this._modes.style;
    st.top = st.bottom = st.left = st.right = st.translate = "";
    const a: HTMLButtonElement & { _k?: string } = document.createElement("button");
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
    nav.append(this._modes, a);
    this._nav = nav;
    this._mlink = a;
    this._muMem = {};
  },

  _renderMusicLink() {
    const a = this._mlink;
    const mu = this._config.music;
    if (!a || !this._hass || !mu) return;
    const md = musicModel(this._hass, mu, this._muMem);
    const n = md.count;
    const ppl = md.avatars;
    const key = JSON.stringify([n, ppl.map((p) => [p.name, p.pic])]);
    if (key === a._k) return;
    a._k = key;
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
        ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`
        : names.join("");
    a.setAttribute(
      "aria-label",
      `Music, ${n ? `${String(n)} playing` : "nothing playing"}${who ? `: ${who}` : ""}. Opens the Music page`,
    );
    a.title = "Music";
  },
};

Object.assign(HouseViewCard.prototype, methods);
