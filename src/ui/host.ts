/**
 * The card's element, `house-view-card`: what Home Assistant gives it and asks of it. It loads
 * the configuration it is given and shows the house that configuration describes, or the Music
 * page, or what went wrong.
 *
 * @packageDocumentation
 */

import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import type { Hass } from "../core/hass.ts";
import type { Yaml } from "../core/values.ts";
import { CARD_TAG } from "../core/log.ts";
import { haLanguage, useLanguage } from "../core/i18n.ts";
import { DEFAULT_ICONS, type IconMap } from "../config/icons.ts";
import { configForm, STUB_CONFIG, type ConfigForm } from "./editor.ts";
import { inLanguage, loadCard, type Loaded } from "./load.ts";
import { MusicPage } from "./music/page.ts";
import { HouseView } from "./card.ts";

/** The tag of the house the card shows. */
export const HOUSE_TAG = "hv-house";

/** How long a load that failed waits before the next try. */
const RETRY_MS = 15000;

/** Whether two configurations say the same. */
function same(a: Yaml | undefined, b: Yaml): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The card. A configuration is loaded as soon as it is given; a new one that says something else
 * is loaded anew, and its house replaces the one shown, with nothing of the old one kept.
 */
export class HouseViewCard extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
  `;

  /** The configuration given last. */
  #config: Yaml | undefined;
  #hass: Hass | undefined;
  /** The configuration being loaded, while one is. */
  #loading: Yaml | undefined;
  /** The configuration loaded last, whether it loaded or failed. */
  #tried: Yaml | undefined;
  #house: HouseView | undefined;
  #music: { readonly el: HTMLElement; readonly page: MusicPage } | undefined;
  /** What the card shows, as loaded, to show anew in another language. */
  #shown: { readonly config: Yaml; readonly loaded: Loaded } | undefined;
  #error: string | undefined;
  /** The next try, while a load that failed waits for it. */
  #retry: ReturnType<typeof setTimeout> | undefined;

  /** The icons the card picks by itself, by name. */
  static get icons(): IconMap {
    return { ...DEFAULT_ICONS };
  }

  /** The configuration a card added from the card picker starts with. */
  static getStubConfig(): Yaml {
    return { ...STUB_CONFIG };
  }

  /** The visual editor's form. */
  static getConfigForm(): ConfigForm {
    return configForm();
  }

  /**
   * Takes the card's configuration; one that says the same as the last is kept as it is.
   *
   * @throws An error naming what the configuration lacks.
   */
  setConfig(config: Yaml): void {
    if (!config.config && !config.tabs)
      throw new Error("Add config: /local/.../house.yaml or tabs: to the card");
    if (config.config !== undefined && typeof config.config !== "string")
      throw new Error("config: must be the path of a YAML file");
    if (config.tabs !== undefined && !Array.isArray(config.tabs))
      throw new Error("tabs: must be a list");
    if (same(this.#config, config)) return;
    this.#config = config;
    this.#load();
  }

  /** Home Assistant's state, given anew on every change; a new language draws the card anew. */
  set hass(hass: Hass) {
    this.#hass = hass;
    const shown = this.#shown;
    if (useLanguage(hass) && shown && shown.config === this.#config) {
      this.#done(shown.config, inLanguage(shown.loaded), undefined);
      return;
    }
    if (this.#house) this.#house.hass = hass;
    if (this.#music) this.#music.page.hass = hass;
  }

  /** The house shown, once one is loaded. */
  get house(): HouseView | undefined {
    return this.#house;
  }

  /** The Music page shown, once one is loaded. */
  get musicPage(): MusicPage | undefined {
    return this.#music?.page;
  }

  getCardSize(): number {
    return 8;
  }

  getGridOptions(): Yaml {
    return { columns: "full", min_columns: 6 };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#music?.page.resume();
    if (this.#error !== undefined) this.#again();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#music?.page.pause();
    clearTimeout(this.#retry);
  }

  /** Tries a configuration that failed to load once more. */
  #again(): void {
    this.#tried = undefined;
    this.#load();
  }

  /** Loads the configuration given last, unless it is loading, loaded or was tried already. */
  #load(): void {
    const config = this.#config;
    if (!config || this.#loading || this.#tried === config) return;
    clearTimeout(this.#retry);
    this.#loading = config;
    this.#tried = config;
    const lang = haLanguage();
    loadCard(config).then(
      (loaded) => {
        // Home Assistant may have given its language only while the configuration loaded.
        this.#done(config, haLanguage() === lang ? loaded : inLanguage(loaded), undefined);
      },
      (e: unknown) => {
        this.#done(config, undefined, e instanceof Error ? e.message : String(e));
      },
    );
  }

  /** Shows what a load gave, unless another configuration was given meanwhile: that one loads. */
  #done(config: Yaml, loaded: Loaded | undefined, error: string | undefined): void {
    this.#loading = undefined;
    if (config !== this.#config) {
      this.#load();
      return;
    }
    this.#music?.page.destroy();
    this.#music = undefined;
    this.#house = undefined;
    this.#shown = loaded && { config, loaded };
    this.#error = error;
    // Home Assistant may be restarting, or the network gone for a moment: it is tried again until
    // it loads, so a tablet on a wall needs nobody to load the page again.
    if (error !== undefined && this.isConnected)
      this.#retry = setTimeout(() => {
        this.#again();
      }, RETRY_MS);
    if (loaded?.kind === "music") {
      const el = document.createElement("div");
      el.className = "music-page";
      this.#music = { el, page: new MusicPage(el, loaded.options) };
      if (this.#hass) this.#music.page.hass = this.#hass;
    } else if (loaded) {
      const house = new HouseView();
      house.show(loaded, this.#hass);
      this.#house = house;
    }
    this.requestUpdate();
  }

  protected override render(): TemplateResult | HTMLElement | typeof nothing {
    if (this.#error !== undefined) {
      const error = `${CARD_TAG}: ${this.#error}`;
      return html`<ha-card><div style="padding:16px;color:var(--error-color,#db4437)">${error}</div></ha-card>`;
    }
    return this.#house ?? this.#music?.el ?? nothing;
  }
}
