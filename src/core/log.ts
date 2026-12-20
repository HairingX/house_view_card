/**
 * The card's messages in the browser's console.
 *
 * @packageDocumentation
 */

/** The card's custom element name, which starts every message it writes. */
export const CARD_TAG = "house-view-card";

/**
 * Says in the console what is wrong or what failed, as `house-view-card: <where>: <what>`; the
 * details follow as they are, for the console to show.
 */
export function warn(message: string, ...detail: unknown[]): void {
  console.warn(`${CARD_TAG}: ${message}`, ...detail);
}
