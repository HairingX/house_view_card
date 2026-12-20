/**
 * The Music page's commands to Home Assistant: service calls, which say in the snackbar when they
 * are refused, and websocket messages.
 *
 * @packageDocumentation
 */

import type { HassMessage } from "../../core/hass.ts";
import { type Yaml } from "../../core/values.ts";
import { CARD_TAG, warn } from "../../core/log.ts";
import { playerName } from "../../model/music-now.ts";
import { failText } from "../../model/music-play.ts";
import { snack } from "./dialogs.ts";
import type { MusicPage } from "./page.ts";
import { t } from "../../core/i18n.ts";

/** Calls a service: true when Home Assistant took it; else the snackbar says so, with Try again. */
export function call(
  page: MusicPage,
  domain: string,
  service: string,
  data: Yaml,
  what?: string,
): Promise<boolean> {
  const h = page._h;
  if (!h || data.entity_id === undefined || data.entity_id === null) return Promise.resolve(false);
  return Promise.resolve()
    .then(() => h.callService(domain, service, data, undefined, false))
    .then(
      () => true,
      (e: unknown) => {
        const name = what ?? playerName(page.md, page.m, page._h?.states, data.entity_id);
        const retry = (): void => {
          void call(page, domain, service, data, what);
        };
        warn(`music: ${domain}.${service} failed`, data, e);
        snack(page, failText(e, name), t("tryAgain"), retry, 10000);
        return false;
      },
    );
}

/** A step that may fail without a word. */
export function quiet(
  page: MusicPage,
  domain: string,
  service: string,
  data: Yaml,
): Promise<boolean> {
  const h = page._h;
  return Promise.resolve()
    .then(() => h?.callService(domain, service, data, undefined, false))
    .then(
      () => true,
      () => false,
    );
}

/** Sends a websocket message to Home Assistant; rejects without a connection. */
export async function ws(page: MusicPage, msg: HassMessage): Promise<unknown> {
  const c = page._h?.connection;
  if (!c) throw new Error(`${CARD_TAG}: music: no connection to Home Assistant`);
  return c.sendMessagePromise(msg);
}
