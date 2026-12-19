/**
 * Opening a thing's window: one put together in the YAML, a room's climate, a motion sensor, a
 * thing's history, every value of its device, or Home Assistant's own dialog and device page.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { attrStr, domainOf } from "../core/hass.ts";
import { isYaml, listOf, or, type Yaml } from "../core/values.ts";
import {
  deviceAction,
  deviceGroup,
  deviceIds,
  groupNames,
  isRisky,
  rowName,
  rowValue,
  showsSince,
} from "../model/device.ts";
import { climateWindow, motionId, motionWindow } from "../model/markers.ts";
import { readWindow } from "../config/windows.ts";
import { HouseView } from "./card.ts";
import { paint } from "./lit.ts";
import type { StateIcon } from "./types.ts";

/** A row of a device's window, and what it shows. */
interface DeviceRow {
  readonly id: string;
  readonly b: HTMLButtonElement;
  readonly si: StateIcon | null;
  /** The row's name, before the small text that says since when. */
  readonly label: Text;
  readonly v: HTMLElement;
  readonly sn: HTMLElement;
}

const methods: Pick<
  HouseView,
  | "_openWindow"
  | "_climateWindow"
  | "_motionWindow"
  | "_openMotion"
  | "_openClimate"
  | "_openDevice"
  | "_openHistory"
  | "_devicePage"
  | "_moreInfo"
> &
  ThisType<HouseView> = {
  async _openWindow(name, entityId, tab) {
    const w = Object.hasOwn(this._config.windows, name) ? this._config.windows[name] : undefined;
    (await this._win()).openWindow(this, name, w, entityId, {
      ...(tab === undefined ? {} : { tab }),
    });
  },

  _climateWindow(it) {
    return readWindow(climateWindow(it, this._hass, this._itemName(it)));
  },

  _motionWindow(mo) {
    return readWindow(motionWindow(mo, this._hass, this._itemName(mo)));
  },

  async _openMotion(mo) {
    const id = motionId(mo);
    if (!id) return;
    if (mo.window) {
      await this._openWindow(mo.window, id);
      return;
    }
    (await this._win()).openWindow(this, id, this._motionWindow(mo), id, {
      key: () => `motion:${id}`,
    });
  },

  async _openClimate(it, tab) {
    const id = or(it.climate[0], it.temperature[0]);
    if (it.window) {
      await this._openWindow(it.window, id);
      return;
    }
    (await this._win()).openWindow(this, id ?? "", this._climateWindow(it), id, {
      ...(tab === undefined ? {} : { tab }),
      key: (k: string | null | undefined) =>
        `climate:${String(id)}${k != null && it.climate.length > 1 ? ":" + k : ""}`,
    });
  },

  // A device in a window of its own, with no navigation away from the dashboard. Read-only, only
  // what it reports opens its details: nothing can be switched, set or run.
  _openDevice(entityId, { readOnly = false } = {}) {
    // What must stay on stays read-only however its values are opened: a warning, a reload.
    const ro = this._itemOf(entityId)?.tap_action?.action === "turn-on" ? true : readOnly;
    const h = this._hass;
    const dev = h?.entities?.[entityId]?.device_id;
    const d = h && dev ? h.devices?.[dev] : undefined;
    if (!h || !dev || !d) {
      if (!ro) this._moreInfo(entityId);
      return;
    }
    const dn = or(or(d.name_by_user, d.name), "");
    const body = this._sheet(or(dn, entityId), `device:${entityId}`);
    const g = document.createElement("div");
    g.className = "devl";
    body.appendChild(g);
    const first = this._config.ui.device_first;
    const ids = deviceIds(h, dev, ro, first);
    const names = groupNames(ro);
    let last = -1;
    let host: HTMLElement = g;
    const rows = ids.map((id): DeviceRow => {
      const gi = deviceGroup(id, h.entities?.[id]?.entity_category, first);
      if (gi !== last) {
        last = gi;
        if (gi === 3 && ids.length > 8) {
          const det = document.createElement("details");
          det.className = "devg";
          paint(det, html`<summary>${names[gi]}</summary>`);
          g.appendChild(det);
          host = det;
        } else {
          const h5 = document.createElement("h5");
          h5.className = "devh";
          h5.textContent = String(names[gi]);
          g.appendChild(h5);
          host = g;
        }
      }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "devr";
      const si = this._iconEl(b, null, "lamp");
      const nm = document.createElement("span");
      const v = document.createElement("b");
      b.append(nm, v);
      const sn = document.createElement("small");
      sn.className = "sn";
      const label = document.createTextNode("");
      nm.append(label, sn);
      const row: DeviceRow = { id, b, si, label, v, sn };
      // Switches and lights switch right here, a button is pressed; anything else opens its details.
      const dom = domainOf(id);
      const act = deviceAction(id);
      if (ro) {
        if (["sensor", "binary_sensor"].includes(dom))
          this._hold(
            b,
            () => {
              this._moreInfo(id);
            },
            () => {
              this._moreInfo(id);
            },
          );
        else {
          b.classList.add("ro");
          b.disabled = true;
        }
        host.appendChild(b);
        return row;
      }
      if (act) b.classList.add("act");
      // Restarting the wall tablet takes a hold.
      const risky = act === "press" && isRisky(id, this._config.ui.hold_to_press);
      const run = (): void => {
        // Home Assistant cannot reach it: nothing to run.
        if (this._hass?.states[id]?.state === "unavailable") return;
        this._ok(b);
        this._svc(act === "toggle" ? "homeassistant" : dom, act === "toggle" ? "toggle" : "press", {
          entity_id: id,
        });
      };
      if (risky) b.classList.add("risky");
      this._hold(
        b,
        () => {
          if (!act || risky) this._moreInfo(id);
          else run();
        },
        () => {
          if (risky) run();
          else this._moreInfo(id);
        },
      );
      host.appendChild(b);
      return row;
    });
    const draw = (): void => {
      const hs = this._hass;
      if (!hs) return;
      for (const { id, b, si, label, v, sn } of rows) {
        const st = hs.states[id];
        if (si) {
          si.hass = hs;
          si.stateObj = st;
        }
        const nt = rowName(st, id, dn);
        if (label.nodeValue !== nt) label.nodeValue = nt;
        const since = showsSince(id, st) ? this._sinceText(st) : "";
        if (sn.textContent !== since) sn.textContent = since;
        b.classList.toggle("na", st?.state === "unavailable");
        // A command shows what a tap does, not when it last ran.
        const t = rowValue(id, st, hs);
        if (v.textContent !== t) v.textContent = t;
      }
    };
    this._sheetRenders.push(draw);
    draw();
  },

  // On a marker: its on and off (not for what must not be turned off), its readings over the last
  // day shaded while it was on, then all its device's values.
  async _openHistory(entityId, it, readOnly) {
    const name = or(or(it.name, attrStr(this._hass?.states[entityId], "friendly_name")), entityId);
    const h = it.history;
    const o: Yaml = isYaml(h) ? h : { entities: h };
    // What must stay on shows when it was off, in red, listed.
    const shade = readOnly
      ? { entity: entityId, is: "off", label: "Off", color: "#ff8a7a59", list: true }
      : { entity: entityId, is: "on", label: "On" };
    const w = readWindow({
      title: name,
      blocks: [
        ...(readOnly ? [] : [{ type: "switches", items: [{ entity: entityId, label: "On" }] }]),
        {
          type: "history",
          entities: listOf(o.entities),
          hours: o.hours,
          periods: o.periods,
          shade,
        },
        { type: "device", entity: entityId, read_only: readOnly },
      ],
    });
    (await this._win()).openWindow(this, `history:${entityId}`, w, entityId, {
      key: () => `history:${entityId}`,
    });
  },

  // Home Assistant's own page of the device, as if navigated to in Home Assistant.
  _devicePage(entityId) {
    const dev = this._hass?.entities?.[entityId]?.device_id;
    if (!dev) {
      this._moreInfo(entityId);
      return;
    }
    history.pushState(null, "", `/config/devices/device/${dev}`);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  },

  _moreInfo(entityId) {
    // Home Assistant's own dialog: no window of the card's is opened from it.
    this._drillFrom = null;
    if (entityId)
      this.dispatchEvent(
        new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
      );
  },
};
Object.assign(HouseView.prototype, methods);
