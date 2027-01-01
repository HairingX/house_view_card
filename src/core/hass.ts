/**
 * The part of Home Assistant's frontend the card reads: the `hass` object a dashboard gives every
 * card, declared as far as the card uses it, and readers that narrow what it holds.
 *
 * @packageDocumentation
 */

/** An entity's state, as `hass.states` holds it. */
export interface HassEntity {
  /** The entity's id, such as `light.kitchen`. */
  readonly entity_id: string;
  /** Its state, always a string. */
  readonly state: string;
  /** Its attributes; what each holds depends on the entity. */
  readonly attributes: Readonly<Record<string, unknown>>;
  /** When the state last changed, an ISO 8601 time. */
  readonly last_changed: string;
  /** When the state or an attribute last changed, an ISO 8601 time. */
  readonly last_updated: string;
}

/** An entity's entry in the registry the frontend keeps (`hass.entities`). */
export interface EntityEntry {
  readonly entity_id?: string;
  readonly device_id?: string | null;
  readonly area_id?: string | null;
  readonly hidden?: boolean;
  readonly entity_category?: string | null;
  readonly labels?: readonly string[];
  readonly platform?: string;
  readonly name?: string | null;
}

/** A device's entry in the registry the frontend keeps (`hass.devices`). */
export interface DeviceEntry {
  readonly id?: string;
  readonly name?: string | null;
  readonly name_by_user?: string | null;
  readonly area_id?: string | null;
  readonly labels?: readonly string[];
  readonly model?: string | null;
  readonly model_id?: string | null;
  readonly manufacturer?: string | null;
  /** The config entry that made the device, such as an account of an integration. */
  readonly primary_config_entry?: string | null;
  readonly config_entries?: readonly string[];
}

/** An area's entry in the registry the frontend keeps (`hass.areas`). */
export interface AreaEntry {
  readonly area_id?: string;
  readonly name?: string;
  readonly icon?: string | null;
}

/** The user's language and clock, as the profile sets them. */
export interface HassLocale {
  readonly language?: string;
  /** "12", "24", or "language" / "system" for the language's own. */
  readonly time_format?: string;
  readonly number_format?: string;
}

/** A websocket message to Home Assistant. */
export interface HassMessage {
  readonly type: string;
  readonly [key: string]: unknown;
}

/** The websocket connection to Home Assistant. */
export interface HassConnection {
  sendMessagePromise(message: HassMessage): Promise<unknown>;
  subscribeMessage(
    callback: (message: unknown) => void,
    message: HassMessage,
  ): Promise<() => Promise<void> | void>;
}

/** The `hass` object a dashboard sets on every card. */
export interface Hass {
  readonly states: Readonly<Record<string, HassEntity>>;
  readonly entities?: Readonly<Record<string, EntityEntry>>;
  readonly devices?: Readonly<Record<string, DeviceEntry>>;
  readonly areas?: Readonly<Record<string, AreaEntry>>;
  readonly locale?: HassLocale;
  /** Home Assistant's own settings: where its days begin, and the units it shows. */
  readonly config?: {
    readonly time_zone?: string;
    readonly unit_system?: { readonly temperature?: string };
  };
  /** The language the frontend shows, such as `da`. */
  readonly language?: string;
  /** The user who is logged in. */
  readonly user?: { readonly id?: string; readonly name?: string };
  readonly connection?: HassConnection;
  /** False while the websocket to Home Assistant is down. */
  readonly connected?: boolean;
  /**
   * Calls a service. With `notifyOnError` false, a failure is not shown by the frontend; the
   * caller says it.
   */
  callService(
    domain: string,
    service: string,
    data?: Readonly<Record<string, unknown>>,
    target?: Readonly<Record<string, unknown>>,
    notifyOnError?: boolean,
  ): Promise<unknown> | undefined;
  callWS?(message: HassMessage): Promise<unknown>;
  /** The state as the frontend words it, in the user's language and units; newer frontends only. */
  formatEntityState?(entity: HassEntity, state?: string): string;
}

/** An entity's attribute, or undefined when it has none or there is no entity. */
export function attr(entity: HassEntity | null | undefined, name: string): unknown {
  return entity?.attributes[name];
}

/** An attribute as a number, NaN when it is none, as `parseFloat` reads it. */
export function attrNum(entity: HassEntity | null | undefined, name: string): number {
  return parseFloat(String(attr(entity, name)));
}

/** An attribute that is a string, or undefined. */
export function attrStr(entity: HassEntity | null | undefined, name: string): string | undefined {
  const value = attr(entity, name);
  return typeof value === "string" ? value : undefined;
}

/** The entity's domain, the part of its id before the dot. */
export function domainOf(entityId: string): string {
  const dot = entityId.indexOf(".");
  return dot < 0 ? entityId : entityId.slice(0, dot);
}

/** Whether an entity has a state that can be read: neither missing, unknown nor unavailable. */
export function isLive(entity: HassEntity | null | undefined): entity is HassEntity {
  return !!entity && entity.state !== "unavailable" && entity.state !== "unknown";
}
