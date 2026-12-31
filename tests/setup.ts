/**
 * What every test starts from: the page at its root, its address naming no room and no window, and
 * the card speaking English.
 *
 * @packageDocumentation
 */

import { afterAll, beforeEach } from "vitest";
import { useLanguage } from "../src/core/i18n.ts";

beforeEach(() => {
  history.replaceState(null, "", "/");
});

beforeEach(() => {
  useLanguage(undefined);
});

// A card still on the page when its file ends fits its height once more a moment later, when the
// page is gone: every card is taken off first.
afterAll(() => {
  document.body.replaceChildren();
});
