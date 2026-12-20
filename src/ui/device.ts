/**
 * A device's window: every value of the device a thing belongs to, and Home Assistant's own page
 * of it.
 *
 * @packageDocumentation
 */

import { html } from "lit";
import { domainOf } from "../core/hass.ts";
import { or } from "../core/values.ts";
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
import type { HouseView } from "./card.ts";
import { answer, press } from "./press.ts";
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

/** A device's window, and Home Assistant's page of it. */
export class Device {
  readonly #house: HouseView;

  constructor(house: HouseView) {
    this.#house = house;
  }

  /**
   * Opens a device's values in a window of its own, with no navigation away from the dashboard.
   * Read-only, only what it reports opens its details: nothing can be switched, set or run.
   */
  open(entityId: string, { readOnly = false }: { readOnly?: boolean } = {}): void {
    const house = this.#house;
    // What must stay on stays read-only however its values are opened: a warning, a reload.
    const ro = house.markers.itemOf(entityId)?.tap_action?.action === "turn-on" ? true : readOnly;
    const h = house._hass;
    const dev = h?.entities?.[entityId]?.device_id;
    const d = h && dev ? h.devices?.[dev] : undefined;
    if (!h || !dev || !d) {
      if (!ro) house._moreInfo(entityId);
      return;
    }
    const dn = or(or(d.name_by_user, d.name), "");
    const body = house.windows.open(or(dn, entityId), `device:${entityId}`);
    const g = document.createElement("div");
    g.className = "devl";
    body.appendChild(g);
    const first = house._config.ui.device_first;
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
      const si = house.icons.item(b, null, "lamp");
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
          press(
            house,
            b,
            () => {
              house._moreInfo(id);
            },
            () => {
              house._moreInfo(id);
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
      const risky = act === "press" && isRisky(id, house._config.ui.hold_to_press);
      const run = (): void => {
        // Home Assistant cannot reach it: nothing to run.
        if (house._hass?.states[id]?.state === "unavailable") return;
        answer(house, b);
        house._svc(
          act === "toggle" ? "homeassistant" : dom,
          act === "toggle" ? "toggle" : "press",
          {
            entity_id: id,
          },
        );
      };
      if (risky) b.classList.add("risky");
      press(
        house,
        b,
        () => {
          if (!act || risky) house._moreInfo(id);
          else run();
        },
        () => {
          if (risky) run();
          else house._moreInfo(id);
        },
      );
      host.appendChild(b);
      return row;
    });
    const draw = (): void => {
      const hs = house._hass;
      if (!hs) return;
      for (const { id, b, si, label, v, sn } of rows) {
        const st = hs.states[id];
        if (si) {
          si.hass = hs;
          si.stateObj = st;
        }
        const nt = rowName(st, id, dn);
        if (label.nodeValue !== nt) label.nodeValue = nt;
        const since = showsSince(id, st) ? house.markers.since(st) : "";
        if (sn.textContent !== since) sn.textContent = since;
        b.classList.toggle("na", st?.state === "unavailable");
        // A command shows what a tap does, not when it last ran.
        const value = rowValue(id, st, hs);
        if (v.textContent !== value) v.textContent = value;
      }
    };
    house.windows.onRedraw(draw);
    draw();
  }

  /** Opens Home Assistant's own page of a device, as if navigated to in Home Assistant. */
  page(entityId: string): void {
    const dev = this.#house._hass?.entities?.[entityId]?.device_id;
    if (!dev) {
      this.#house._moreInfo(entityId);
      return;
    }
    history.pushState(null, "", `/config/devices/device/${dev}`);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }
}
