/**
 * What every test starts from: the page at its root, its address naming no room and no window, and
 * the card speaking English.
 *
 * @packageDocumentation
 */

import { beforeEach } from "vitest";
import { useLanguage } from "../src/core/i18n.ts";

beforeEach(() => {
  history.replaceState(null, "", "/");
});

beforeEach(() => {
  useLanguage(undefined);
});
