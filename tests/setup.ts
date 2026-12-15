/**
 * What every test starts from: the page at its root, its address naming no room and no window.
 *
 * @packageDocumentation
 */

import { beforeEach } from "vitest";

beforeEach(() => {
  history.replaceState(null, "", "/");
});
