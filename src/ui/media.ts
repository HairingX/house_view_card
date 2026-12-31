/**
 * A room's TV and receiver in one window, opened from either: the receiver's own inputs, what is
 * playing, volume, sound mode and power. Nothing powers on by accident: only a tap on an input or a
 * power button does.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { attr, type HassEntity } from "../core/hass.ts";
import { nonEmpty, str, strings, yaml, type Yaml } from "../core/values.ts";
import { mediaSources } from "../model/media.ts";
import type { HouseView } from "./card.ts";
import { answer } from "./press.ts";
import { paint } from "./lit.ts";
import { t } from "../core/i18n.ts";

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, string>> = {},
  text = "",
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text) el.textContent = text;
  return el;
}

/** An input pulses from its tap until the receiver has switched to it, at most this long. */
const PENDING_MS = 20000;

/** A room's TV and receiver, in one window. */
export class Media {
  readonly #house: HouseView;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /** Opens the window of a room's `media:`; nothing without a receiver. */
  open(m: Yaml | undefined): void {
    const h = this.#house;
    const R = str(m?.receiver);
    if (!m || !R) return;
    const tv = str(m.tv);
    const st = (id: string | undefined): HassEntity | undefined =>
      id === undefined ? undefined : h._hass?.states[id];
    const body = h.windows.open("");
    const box = body.parentElement;
    box?.classList.add("media");
    const title = box?.querySelector("h3 span") ?? document.createElement("span");
    const pow = make("div", { class: "mx-pow" });
    const offLine = make("div", { class: "mx-off" });
    const art = make("div", { class: "art" });
    const nowTitle = make("b");
    const nowBy = make("span");
    const nowState = make("small");
    const tr = make("div", { class: "tr" });
    const now = make("div", { class: "mx-now" });
    const tx = make("div", { class: "tx" });
    tx.append(nowTitle, nowBy, nowState);
    now.append(art, tx, tr);
    const head = make("h4", { class: "mx-h" }, t("input"));
    const srcBox = make("div", { class: "mx-src" });
    const mute = make("button", { type: "button", class: "mute", "aria-label": t("mute") });
    const dn = make("button", { type: "button", class: "dn", "aria-label": t("volumeDown") }, "−");
    const sl = make("input", {
      type: "range",
      min: "0",
      max: "100",
      step: "1",
      "aria-label": t("volume"),
    });
    const up = make("button", { type: "button", class: "up", "aria-label": t("volumeUp") }, "+");
    const vv = make("b", { class: "vv" });
    const snd = make("select", { class: "snd" });
    const row = make("div", { class: "mx-row" });
    paint(
      body,
      html`${pow}${offLine}
      ${now}
      ${head}${srcBox}
      <div class="mx-vol">${mute}${dn}
        ${sl}${up}${vv}</div>
      ${row}`,
    );
    paint(row, html`<label>${t("sound")}${snd}</label>`);
    const svc = (service: string, data: Record<string, unknown>): void => {
      h._svc("media_player", service, data);
    };
    // the receiver ignores commands while it starts: power first where needed, then the input
    const on = (id: string): void => {
      if (st(id)?.state === "off") svc("turn_on", { entity_id: id });
    };
    let pend: { src: string; t: number } | null = null;
    let key = "";
    const pick = (src: string, el: HTMLElement): void => {
      answer(h, el);
      const off = st(R)?.state === "off";
      on(R);
      if (tv) on(tv);
      pend = { src, t: Date.now() };
      key = "";
      draw();
      // a receiver that was off takes a few seconds to wake
      setTimeout(
        () => {
          svc("select_source", { entity_id: R, source: src });
        },
        off ? 4000 : 0,
      );
    };
    // the slider sends while it is dragged, at most every 300 ms, and once more on release
    let vt = 0;
    let dragging = false;
    const setVol = (v: number): void => {
      svc("volume_set", { entity_id: R, volume_level: Math.max(0, Math.min(1, v)) });
    };
    sl.addEventListener("input", () => {
      dragging = true;
      vv.textContent = sl.value + "%";
      if (Date.now() - vt > 300) {
        vt = Date.now();
        setVol(Number(sl.value) / 100);
      }
    });
    sl.addEventListener("change", () => {
      dragging = false;
      setVol(Number(sl.value) / 100);
    });
    dn.addEventListener("click", () => {
      svc("volume_down", { entity_id: R });
    });
    up.addEventListener("click", () => {
      svc("volume_up", { entity_id: R });
    });
    mute.addEventListener("click", () => {
      svc("volume_mute", { entity_id: R, is_volume_muted: !attr(st(R), "is_volume_muted") });
    });
    snd.addEventListener("change", () => {
      svc("select_sound_mode", { entity_id: R, sound_mode: snd.value });
    });
    const icon = (n: string): Node => {
      const i = document.createElement("ha-icon");
      i.setAttribute("icon", n);
      return customElements.get("ha-icon") ? i : document.createTextNode("");
    };
    mute.appendChild(icon(h.icons.of("volume")));
    const sourceIcons = yaml(m.source_icons);
    const nowPlaying = yaml(m.now_playing);
    const draw = (): void => {
      const r = st(R);
      const a = r?.attributes ?? {};
      const down = !r || r.state === "unavailable";
      const off = r?.state === "off";
      title.textContent =
        nonEmpty(m.name) ??
        nonEmpty(h.rooms.current ? h.rooms.name(h.rooms.current) : "") ??
        nonEmpty(a.friendly_name) ??
        t("media");
      offLine.textContent = down ? t("receiverDown") : "";
      offLine.hidden = !down;
      body.classList.toggle("down", down);
      const srcs = mediaSources(a.source_list, m.hide_sources, m.sources === "renamed");
      const source = a.source;
      if (pend && ((!off && source === pend.src) || Date.now() - pend.t > PENDING_MS)) pend = null;
      const modes = Array.isArray(a.sound_mode_list) ? strings(a.sound_mode_list) : [];
      const k = JSON.stringify([
        srcs,
        source,
        off,
        a.sound_mode_list,
        a.sound_mode,
        a.is_volume_muted,
        st(tv)?.state,
        pend?.src,
      ]);
      if (k !== key) {
        key = k;
        srcBox.textContent = "";
        head.hidden = !srcs.length;
        // an input with an icon (source_icons:, as a receiver has none of its own) shows it above its name
        for (const s of srcs) {
          const b = make("button", { type: "button" });
          const ic = sourceIcons[s];
          if (ic) {
            b.classList.add("ic");
            const i = document.createElement("i");
            h.icons.item(i, ic);
            b.append(i, make("span", {}, s));
          } else b.textContent = s;
          if (pend?.src === s) b.classList.add("pend");
          else if (!pend && !off && s === source) b.classList.add("cur");
          b.disabled = down;
          b.addEventListener("click", () => {
            pick(s, b);
          });
          srcBox.appendChild(b);
        }
        snd.textContent = "";
        for (const s of modes) {
          const o = document.createElement("option");
          o.value = o.textContent = s;
          o.selected = s === a.sound_mode;
          snd.appendChild(o);
        }
        snd.disabled = down || off;
        row.hidden = !modes.length;
        const muted = !!a.is_volume_muted;
        mute.classList.toggle("on", muted);
        mute.setAttribute("aria-pressed", String(muted));
        mute.querySelector("ha-icon")?.setAttribute("icon", h.icons.of(muted ? "muted" : "volume"));
        pow.textContent = "";
        const pw = (id: string, label: string): void => {
          const s = st(id);
          if (!s) return;
          const b = make("button", { type: "button" });
          const isOn = !["off", "standby", "unavailable"].includes(s.state);
          b.className = isOn ? "on" : "";
          b.disabled = s.state === "unavailable";
          b.append(icon(h.icons.of("power")), ` ${label}`);
          b.addEventListener("click", () => {
            answer(h, b);
            svc(isOn ? "turn_off" : "turn_on", { entity_id: id });
          });
          pow.appendChild(b);
        };
        if (tv) pw(tv, "TV");
        pw(R, t("receiver"));
        const all = make("button", { type: "button", class: "alloff" }, t("allOff"));
        all.addEventListener("click", () => {
          answer(h, all);
          svc("turn_off", { entity_id: tv ? [R, tv] : [R] });
        });
        pow.appendChild(all);
      }
      if (!dragging) {
        const level = a.volume_level;
        const v = Math.round(Number(level ?? 0) * 100);
        sl.value = String(v);
        vv.textContent = level != null ? String(v) + "%" : "–";
      }
      sl.disabled = dn.disabled = up.disabled = mute.disabled = down || off;
      // what plays: the player behind the input (now_playing:), else just the input
      const pid = typeof source === "string" ? str(nowPlaying[source]) : undefined;
      const p = !off && pid ? st(pid) : undefined;
      const pa = p?.attributes ?? {};
      const pic = nonEmpty(pa.entity_picture);
      now.hidden = off || down;
      nowTitle.textContent = nonEmpty(pa.media_title) ?? nonEmpty(source) ?? "";
      const by = [pa.media_artist, pa.media_album_name].filter(Boolean).join(" · ");
      const app = nonEmpty(pa.app_name);
      nowBy.textContent = by || (app && app !== pa.media_title ? app : "");
      nowState.textContent = p
        ? p.state === "playing"
          ? t("playing")
          : p.state === "paused"
            ? t("paused")
            : ""
        : "";
      // no picture of what plays: the input's own icon, where it has one
      const aic = pic
        ? ""
        : (nonEmpty(typeof source === "string" ? sourceIcons[source] : null) ?? "");
      if (art.dataset.src !== (pic ?? "") || art.dataset.ic !== aic) {
        art.dataset.src = pic ?? "";
        art.dataset.ic = aic;
        art.style.backgroundImage = pic ? `url("${pic}")` : "";
        art.textContent = "";
        if (aic) h.icons.item(art, aic);
      }
      const tk = p ? p.state : "";
      if (tr.dataset.k !== tk) {
        tr.dataset.k = tk;
        tr.textContent = "";
        if (p && pid && ["playing", "paused"].includes(p.state)) {
          for (const [ic, s] of [
            [h.icons.of("previous"), "media_previous_track"],
            [h.icons.of(p.state === "playing" ? "pause" : "play"), "media_play_pause"],
            [h.icons.of("next"), "media_next_track"],
          ] as const) {
            const b = make("button", { type: "button" });
            b.appendChild(icon(ic));
            b.addEventListener("click", () => {
              svc(s, { entity_id: pid });
            });
            tr.appendChild(b);
          }
        }
      }
    };
    h.windows.onRedraw(draw);
    draw();
  }
}
