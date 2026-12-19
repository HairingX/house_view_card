/**
 * House View Card's bundle: defines `house-view-card` and offers it in the dashboard's card
 * picker.
 *
 * @packageDocumentation
 */

import { CARD_TAG, HouseView } from "./ui/card.ts";
import { HOUSE_TAG, HouseViewCard } from "./ui/host.ts";
import "./ui/core.ts";
import "./ui/build.ts";
import "./ui/icons.ts";
import "./ui/markers.ts";
import "./ui/waste.ts";
import "./ui/device.ts";
import "./ui/sheets.ts";
import "./ui/nav.ts";
import "./ui/rooms.ts";
import "./ui/room-panel.ts";
import "./ui/media.ts";
import "./ui/covers.ts";
import "./ui/controls.ts";
import "./ui/warnings.ts";
import "./ui/cameras.ts";
import "./ui/ev/charger.ts";
import "./ui/ev/car.ts";
import "./ui/ev/parts.ts";
import "./ui/ev/prices.ts";
import "./ui/music/link.ts";

/** A card the dashboard's card picker offers. */
interface CustomCard {
  readonly type: string;
  readonly name: string;
  readonly description: string;
  readonly preview: boolean;
  readonly documentationURL: string;
}

declare global {
  interface Window {
    customCards?: CustomCard[];
  }
}

/** The card's version, as the build embeds it. */
export const CARD_VERSION = __CARD_VERSION__;

if (!customElements.get(CARD_TAG)) {
  customElements.define(HOUSE_TAG, HouseView);
  customElements.define(CARD_TAG, HouseViewCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({
    type: CARD_TAG,
    name: "House view",
    description: "A picture of your house with live, configurable layers",
    // The preview would need a house pack, which no other home has.
    preview: false,
    documentationURL: "https://github.com/HairingX/house_view_card/blob/main/docs/configuration.md",
  });
  console.info(
    `%c ${CARD_TAG} %c ${CARD_VERSION} `,
    "background:#f2b45c;color:#2a1a05",
    "background:#222;color:#ddd",
  );
}
