/**
 * The card's element, `house-view-card`: what it holds while it runs, and the contract of every
 * member its parts implement.
 *
 * The members stay one surface on the element, named as they are, because the browser cases and
 * the tap log reach them there. Their code lives in one module per area, each installing its
 * members on the prototype; this module declares them all, so that every area calls every other
 * through the element and each call is checked.
 *
 * @packageDocumentation
 */

import type { Hass, HassEntity } from "../core/hass.ts";
import type { Point, Yaml } from "../core/values.ts";
import type {
  ApplianceItem,
  CameraItem,
  CardConfig,
  ClimateItem,
  CoverItem,
  EntityItem,
  EvItem,
  Item,
  LightItem,
  MotionItem,
  WasteItem,
} from "../config/card.ts";
import { DEFAULT_ICONS, type IconMap, type IconName } from "../config/icons.ts";
import type { ActionConfig } from "../config/actions.ts";
import { configForm, STUB_CONFIG, type ConfigForm } from "./editor.ts";
import type {
  AppMarker,
  CamTile,
  ClimateMarker,
  ControlFab,
  CoverMarker,
  CurtainPart,
  EntityMarker,
  EvMarker,
  Glow,
  LightMarker,
  Manifest,
  MarkerEl,
  MotionMarker,
  OpenPanel,
  Own,
  PointerDown,
  Room,
  RoomChip,
  SoftGlow,
  StateIcon,
  TabElement,
  UiPad,
  WasteMarker,
  Warning,
} from "./types.ts";
import type * as Windows from "./windows.ts";
import type { MusicPage, MusicMemory } from "./music/page.ts";
import type { HeatHistory } from "./heat.ts";
import type { TapLog } from "./tap-log.ts";
import type { ScreenFit } from "./fit.ts";
import type * as Ev from "./ev/types.ts";
import type * as Wastes from "../model/waste.ts";
import type * as Rooms from "../model/rooms.ts";
import type { CarOps } from "../model/car.ts";
import type { CropBounds } from "../model/crop.ts";

/** The element's tag. */
export const CARD_TAG = "house-view-card";

/**
 * A picture of the house with live, configurable layers on top. Everything it shows comes from
 * its configuration; it knows nothing about any particular house.
 */
export class HouseViewCard extends HTMLElement {
  // ---------- the card and Home Assistant (card.ts) ----------
  /** The card's own configuration, as the dashboard gives it. */
  _inline: Yaml | undefined;
  _hass: Hass | undefined;
  declare _config: CardConfig;
  declare _m: Manifest;
  /** The folder of the house pack, where its pictures are. */
  declare _base: string;
  _built = false;
  _loading = false;
  /** The configuration the last load was for: it is loaded once, whether it loads or fails. */
  _loadedConfig: Yaml | undefined;
  /** The keys in the configuration the card does not know, each as a line to read. */
  _cfgIssues: string[] = [];
  /** Every entity the house shows: a change to any of them draws it again. */
  _ids: string[] = [];
  _idsE: unknown;
  _refs: string[] | null = null;
  _sceneIds: string[] | undefined;
  _sceneT = 0;
  /** A finger is down: Home Assistant's updates wait until it lifts. */
  _down = false;
  _held: Hass | true | null = null;
  _lift: (() => void) | undefined;
  _day: number | undefined;
  _bg: { night: number[]; day: number[] } | undefined;
  declare setConfig: (config: Yaml) => void;
  declare getCardSize: () => number;
  declare getGridOptions: () => Yaml;
  declare _update: (old: Hass | null, hass: Hass) => void;
  /** Loads the configuration unless it is loaded, loading or was tried already. */
  declare _loadNew: () => void;
  declare _load: (config: Yaml) => Promise<void>;
  declare _watched: (h?: Hass) => string[];
  declare _changed: (a: Hass, b: Hass) => boolean;
  declare _img: (name: string) => string;
  declare _screenAngle: (v: readonly number[]) => number;
  declare _dayFactor: () => number;
  declare _applyBg: () => void;
  declare _render: () => void;
  declare _st: (id: string | null | undefined) => HassEntity | undefined;
  declare _num: (id: string | null | undefined) => number;
  /** An entity's state in Home Assistant's words, or `blank` when it has none. */
  declare _fmt: (id: string | null | undefined, blank?: string) => string;
  declare _svc: (domain: string, service: string, data?: Yaml) => void;
  declare _moreInfo: (entityId: string | null | undefined) => void;
  declare _devicePage: (entityId: string) => void;
  declare _pref: (key: string, value?: string) => string | null | undefined;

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

  constructor() {
    super();
    // The same function is added and removed as the window's listener.
    this._onPop = this._onPop.bind(this);
    this._onNavigate = this._onNavigate.bind(this);
  }

  /** Home Assistant's state, given anew on every change. */
  set hass(hass: Hass) {
    const old = this._hass;
    this._hass = hass;
    if (this._inline?.page === "music") {
      if (this._musicPage) this._musicPage.hass = hass;
      else this._loadNew();
      return;
    }
    if (!this._built) {
      this._loadNew();
      return;
    }
    // Nothing is rebuilt under a finger: a tap whose button is replaced is lost.
    if (this._down) {
      this._held = this._held ?? old ?? true;
      return;
    }
    this._update(old ?? null, hass);
    this._fillPics();
  }

  connectedCallback(): void {
    this._musicPage?.resume();
    if (this._sf)
      requestAnimationFrame(() => {
        this._fitHeight();
      });
    this._page = location.pathname;
    window.addEventListener("popstate", this._onPop);
    window.addEventListener("location-changed", this._onNavigate);
    if (this._rooms) this._fromUrl(true);
  }

  disconnectedCallback(): void {
    this._sf?.stop();
    this._musicPage?.pause();
    clearInterval(this._brandIv);
    clearTimeout(this._wtT);
    this._brandAsk = false;
    window.removeEventListener("popstate", this._onPop);
    window.removeEventListener("location-changed", this._onNavigate);
    if (this._onVp) {
      window.removeEventListener("resize", this._onVp);
      window.visualViewport?.removeEventListener("resize", this._onVp);
    }
    this._ro?.disconnect();
    clearTimeout(this._idle);
    clearInterval(this._motTimer);
    this._stopCams();
  }

  // ---------- the house and its layers (build.ts) ----------
  declare _stage: HTMLElement;
  declare _world: HTMLElement;
  declare _ui: HTMLElement;
  declare _card: HTMLElement;
  declare _dayimg: HTMLImageElement;
  declare _modes: HTMLElement;
  declare _warn: HTMLElement;
  _nav: HTMLElement | undefined;
  _els: TabElement[] = [];
  _glows: Glow[] | undefined;
  _softGlows: SoftGlow[] = [];
  _pinTabs = new Set<string>();
  _modeBtns: [string, HTMLButtonElement][] = [];
  _mode: string | undefined;
  _compact: boolean | undefined;
  _userFold: boolean | undefined;
  _crop: CropBounds | undefined;
  _cropKey: string | undefined;
  _view: { width: number; height: number } | null = null;
  _kRoom: { key: string; k: number } | undefined;
  _safeKey: string | null | undefined;
  _safeTop = 0;
  _szT: ReturnType<typeof setTimeout> | undefined;
  _idle: ReturnType<typeof setTimeout> | undefined;
  _motTimer: ReturnType<typeof setInterval> | undefined;
  _ro: ResizeObserver | undefined;
  _sf: ScreenFit | undefined;
  _onVp: (() => void) | undefined;
  _page: string | undefined;
  _ghost: PointerDown | null = null;
  _pdown: PointerDown | undefined;
  _pressed: Element | null = null;
  _uiPad: UiPad | null = null;
  _uiPadOn = false;
  declare _build: () => void;
  declare _posTool: () => void;
  declare _cfgNote: () => void;
  declare _roomToPlan: (r: Room, uv: Point, z: number) => [number, number];
  declare _fitHeight: () => void;
  declare _place: (el: HTMLElement, pos: string) => void;
  declare _tabHas: (type: Item["type"], tab?: string) => boolean;
  declare _buildTabs: () => void;
  declare _pickMode: (k: string) => void;
  declare _layout: () => void;
  declare _declutter: () => void;
  declare _safeZone: () => void;
  declare _labFlip: () => void;
  declare _setupCrop: () => void;
  declare _applyCrop: (cw: number, ch: number) => void;
  declare _setMode: (k: string) => void;
  declare _armIdle: () => void;
  declare _at: (el: MarkerEl, at: Point, compact?: Point) => void;
  declare _padFor: (el: HTMLElement | null) => void;

  // ---------- icons and pictures (icons.ts) ----------
  _picEls: Set<HTMLElement & { _seen?: boolean }> | undefined;
  _brandTok: string | false | undefined;
  _brandAsk = false;
  _brandIv: ReturnType<typeof setInterval> | undefined;
  _icObs: MutationObserver | undefined;
  _icT: ReturnType<typeof setTimeout> | undefined;
  _icSeen: WeakMap<Element, number> | undefined;
  declare _ic: (name: IconName) => string;
  declare _iconEl: (host: HTMLElement, icon: unknown, fallback?: string) => StateIcon | null;
  declare _icon: (host: HTMLElement, name: string, color?: string) => void;
  declare _picOf: (v: unknown) => "url" | "tint" | "brand" | "entity" | "icon";
  declare _picImg: (host: HTMLElement, v: string) => boolean;
  declare _fillPics: () => void;
  declare _brandSrc: (v: unknown) => string;
  declare _brandToken: () => void;
  declare _brandImg: (img: HTMLImageElement) => void;
  declare _fillBrands: () => void;
  declare _tint: (sp: HTMLElement) => void;
  declare _iconCheckSoon: () => void;
  declare _iconCheck: () => void;

  // ---------- markers on the house (markers.ts) ----------
  _lights: LightMarker[] = [];
  _ents: EntityMarker[] = [];
  _climates: ClimateMarker[] = [];
  _apps: AppMarker[] = [];
  _motEls: MotionMarker[] = [];
  _wastes: WasteMarker[] = [];
  _devUseFor: unknown;
  _devUse = new Map<string, number>();
  declare _buildLight: (it: LightItem, own: Own) => void;
  declare _buildEntity: (it: EntityItem, own: Own) => void;
  declare _buildClimate: (it: ClimateItem, own: Own) => void;
  declare _buildApp: (it: ApplianceItem, own: Own) => void;
  declare _appIds: (it: ApplianceItem) => {
    state: string;
    job: string | null;
    done: string | null;
  };
  declare _drawApps: () => void;
  declare _buildMot: (mo: MotionItem, own: Own) => void;
  declare _renderMotion: () => void;
  declare _bindTap: (el: HTMLElement, entityId: string, it?: Partial<Item>) => void;
  /** Carries out a tap's or a hold's action: the card's own here, Home Assistant's by Home Assistant. */
  declare _runAction: (
    el: HTMLElement,
    entityId: string | undefined,
    it: Partial<Item>,
    action: ActionConfig,
    kind: "tap" | "hold",
  ) => void;
  declare _toggle: (id: string) => void;
  declare _itemName: (it: Item) => string;
  declare _devUses: (dev: string) => number;
  declare _sinceText: (s: HassEntity | string | null | undefined) => string;
  declare _sinceOf: (ids: readonly string[]) => string;
  declare _itemOf: (entityId: string) => Item | undefined;

  // ---------- the bins (waste.ts) ----------
  declare _buildWaste: (it: WasteItem, own: Own) => void;
  declare _ymd: (d: Date) => string;
  declare _wasteBins: (it: WasteItem) => Wastes.BinState[];
  declare _markBin: (b: Wastes.BinState, out: boolean) => void;
  declare _wasteState: (it: WasteItem) => Wastes.WasteState;
  declare _binIcon: (host: HTMLElement, b: Wastes.BinState, chip?: boolean) => void;
  declare _renderWaste: () => void;
  declare _wasteSheet: (it: WasteItem) => void;

  // ---------- windows of the card's own (sheets.ts) ----------
  _sheetEl: HTMLElement | null = null;
  _sheetKey: string | null = null;
  _sheetStack: string[] = [];
  _sheetRender: (() => void) | null = null;
  _sheetRenders: (() => void)[] = [];
  _drillFrom: string | null = null;
  _winMod: typeof Windows | undefined;
  declare _ok: (el: Element | null | undefined) => void;
  declare _hold: (el: HTMLElement, tap: () => void, hold: () => void) => void;
  declare _drill: () => void;
  declare _sheet: (title: string, key?: string | null) => HTMLElement;
  declare _keepPlace: (box: Element | null) => () => void;
  declare _closeSheet: () => void;
  declare _win: () => Promise<typeof Windows>;
  declare _openWindow: (name: string, entityId?: string | null, tab?: string) => Promise<void>;
  declare _climateWindow: (it: ClimateItem) => Yaml;
  declare _motionWindow: (mo: MotionItem) => Yaml;
  declare _openMotion: (mo: MotionItem) => Promise<void>;
  declare _openClimate: (it: ClimateItem, tab?: string) => Promise<void>;
  declare _openDevice: (entityId: string, opts?: { readOnly?: boolean }) => void;
  declare _openHistory: (entityId: string, it: Partial<Item>, readOnly: boolean) => Promise<void>;
  declare _mediaSheet: (m: Yaml | undefined) => void;

  // ---------- where one is: the address (nav.ts) ----------
  _navQ = false;
  _navGoing = false;
  _navAgain = false;
  _popSkip: string | null = null;
  declare _navParse: () => { room: string | null; sheet: string | null };
  declare _navSoon: () => void;
  declare _syncNav: () => void;
  declare _onPop: () => void;
  declare _onNavigate: () => void;
  declare _fromUrl: (quiet: boolean) => void;
  declare _openKey: (k: string) => void;

  // ---------- rooms (rooms.ts) ----------
  _rooms: Room[] | undefined;
  _roomOpen: Room | null = null;
  _roomAll = false;
  _roomShown: Set<string> | null = null;
  _roomHasExtra = false;
  _opening = false;
  _morphT: ReturnType<typeof setTimeout> | undefined;
  declare _buildRooms: (nightFilter: string) => void;
  declare _polyBox: (pts: readonly Point[]) => [number, number, number, number];
  declare _inRoom: (pt: Point, poly: readonly Point[], tol?: number) => boolean;
  declare _planToWorld: (r: Room, at: Point, z: number) => [number, number, number];
  declare _worldToRoom: (r: Room, w: readonly number[]) => [number, number];
  declare _onWall: (r: Room, w: readonly number[], max?: number) => Rooms.Wall | null;
  declare _placeInRoom: (r: Room) => void;
  declare _spreadRoom: () => void;
  declare _areaOf: (id: string) => string | null | undefined;
  declare _itemKey: (it: Item) => string;
  declare _itemIds: (it: Item) => string[];
  declare _roomLoad: (r: Room) => void;
  declare _roomPrep: (r: Room) => Promise<unknown>;
  declare _preloadRooms: () => void;
  declare _roomTap: (r: Room) => void;
  declare _gone: (it: Item) => boolean;
  declare _seasonal: (id: string) => boolean;
  declare _labels: (id: string) => string[];
  declare _roomName: (r: Room | RoomChip | Yaml) => string;
  declare _roomLamps: (r: Room) => LightItem[];
  declare _openLights: (r: Room) => Promise<void>;
  declare _openRoomSoon: (r: Room) => void;
  declare _openRoom: (r: Room, quiet?: boolean) => void;
  declare _animOk: (r: Room) => boolean;
  declare _roomPts: (r: Room) => Point[];
  declare _planPts: (r: Room, wr: DOMRect) => Point[];
  declare _clipPolys: (el: Element, pts: readonly Point[]) => [string, string];
  declare _fit: (a: readonly Point[], b: readonly Point[]) => Rooms.Affine;
  declare _xf: (f: Rooms.Affine, s: { x: number; y: number }) => string;
  declare _stageXf: (f: Rooms.Affine) => string;
  declare _morph: (
    from: Rooms.Affine | null,
    to: Rooms.Affine | null,
    done: (() => void) | null,
    clip?: [string, string],
  ) => void;
  declare _leaveRoom: (fromUrl?: boolean) => void;
  declare _closeRoom: (fromUrl?: boolean) => void;
  declare _applyVis: () => void;
  declare _applyVis0: () => void;
  declare _roomExtra: (it: Item | undefined) => boolean;

  // ---------- a room's panel (room-panel.ts) ----------
  _rpanel: HTMLElement | null = null;
  _rshow: HTMLElement | null = null;
  _rpKey: string | null = null;
  _rwKey: string | null = null;
  _rpRows: { x: Rooms.RoomThing; ib: HTMLElement; si: StateIcon | null; st: Element }[] = [];
  declare _rpHidden: () => boolean;
  declare _roomPanel: (show: boolean) => void;
  declare _buildRoomPanel: (r: Room) => void;
  declare _roomThings: (r: Room) => Rooms.RoomThings;
  declare _recentScenes: (ids: readonly string[]) => string[];
  declare _allScenes: (ids: readonly string[], room: string) => void;
  declare _renderRoomPanel: () => void;
  declare _renderRoomPanel0: () => void;

  // ---------- curtains and scenes (covers.ts) ----------
  _coverEls: CoverMarker[] = [];
  _coverList: CoverItem[] = [];
  _roomItems: RoomChip[] = [];
  /** The open window's curtain selection: draws it, and starts it with one curtain picked. */
  _paintSel: (() => void) | undefined;
  _selOn: ((me: CurtainPart) => void) | undefined;
  declare _buildCover: (c: CoverItem, own: Own) => void;
  declare _syncDoors: () => void;
  declare _room: (id: string | undefined) => RoomChip | Yaml | null;
  declare _buildRoomChip: (r: RoomChip, own: Own) => void;
  declare _roomScenes: (r: Yaml, h?: Hass) => string[];
  declare _sceneName: (id: string, r?: Yaml) => string;
  declare _roomState: (r: RoomChip) => string;
  declare _toggleCover: (c: CoverItem) => void;
  declare _sceneSheet: (r: RoomChip) => void;
  declare _favs: (r: Yaml) => Yaml[];
  declare _roomLast: (r: Yaml) => string | null;
  declare _coverSheet: (c: CoverItem, r?: RoomChip | Yaml | null) => void;
  declare _skyControls: (host: HTMLElement, list: readonly CoverItem[]) => void;
  declare _winControls: (
    host: HTMLElement,
    list: readonly CoverItem[],
    groups?: readonly { name: string; list: readonly CoverItem[] }[] | null,
  ) => void;
  declare _pos: (id: string | undefined) => number;
  declare _fabricNow: (c: CoverItem) => [number, number];
  declare _fabric: (c: CoverItem) => [number, number];
  declare _scene: (id: string | undefined) => void;
  declare _setFabric: (c: CoverItem, a: number, b: number) => void;
  declare _coveredNow: (c: CoverItem) => boolean;
  declare _covered: (c: CoverItem) => boolean;
  declare _renderCovers: () => void;

  // ---------- action panels (controls.ts) ----------
  _ctls: ControlFab[] = [];
  _cpanel: OpenPanel | null = null;
  _heat: HeatHistory | undefined;
  declare _buildControls: () => void;
  declare _placeControls: () => void;
  declare _ctlItems: (ctl: Yaml, side: string | null, act: Yaml, depth?: number) => unknown[];
  declare _runItems: (items: readonly unknown[]) => Promise<void>;
  declare _closeCPanel: () => void;
  declare _panFor: () => void;
  declare _openHeat: (c: ControlFab) => Promise<void>;
  declare _ctlCovers: (ctl: Yaml, sd: string) => Set<string>;
  declare _ctlHl: (set: Set<string> | null) => void;
  declare _openCPanel: (c: ControlFab) => void;

  // ---------- warnings (warnings.ts) ----------
  _warnList: Warning[] = [];
  _warnKey: string | undefined;
  _warnFold: boolean | undefined;
  _wt = 0;
  _wtT: ReturnType<typeof setTimeout> | undefined;
  _wPrev: Hass["states"] | undefined;
  _wIdsOf: unknown;
  _wUsed = new Set<string>();
  _wDue: number[] | undefined;
  _wDueHit = false;
  _wpins: HTMLElement[] = [];
  _since: Map<string, number> | undefined;
  declare _warnCfg: () => Yaml;
  declare _referenced: () => string[];
  declare _excluded: (id: string, o: Yaml) => boolean;
  declare _warnings: () => Warning[];
  declare _warnBtn: (w: Warning) => HTMLButtonElement;
  declare _warnOpen: (w: Warning) => void;
  declare _doneSheet: (w: Warning) => void;
  declare _markWarn: (list: readonly Warning[]) => void;
  declare _renderRoomWarn: (all?: readonly Warning[]) => void;
  declare _renderRoomWarn0: (all?: readonly Warning[]) => void;
  declare _renderWarnings: () => void;
  declare _warnSheet: () => void;

  // ---------- cameras (cameras.ts) ----------
  _camTiles: CamTile[] = [];
  _camViews: (HTMLElement & { hass?: Hass })[] = [];
  _camTimers: ReturnType<typeof setInterval>[] = [];
  _camR: Map<string, number> | undefined;
  _camRq: Map<string, Promise<number | null>> | undefined;
  _camFail: Map<string, number> | undefined;
  _camFull: HTMLElement | null = null;
  _camFullR: number | undefined;
  declare _buildCam: (c: CameraItem, own: Own) => void;
  declare _camView: (id: string, host: HTMLElement, ratio?: number | null) => Promise<void>;
  declare _fixedAspect: (v: unknown) => number | null;
  declare _camAspect: (c: CameraItem) => number;
  declare _camRatio: (id: string) => Promise<number | null>;
  declare _learnAspects: () => void;
  declare _camDown: (id: string) => boolean;
  declare _startCams: () => void;
  declare _renderCams: () => void;
  declare _stopCams: () => void;
  declare _camMax: (c: CameraItem) => void;
  declare _fitCamFull: () => void;
  declare _camClose: () => void;

  // ---------- the charger and the cars (ev/*.ts) ----------
  _evs: EvMarker[] = [];
  /** The car the plan is for, as chosen in the window. */
  _evPC: number | undefined;
  _lastAte: { k: string; t: number } | undefined;
  /** The energy Charge to just wrote, shown until the charger has it. */
  _goPend: { kwh: number; t: number } | undefined;
  /** The mode and the target the charger's energy was last given for. */
  _lastAim: string | undefined;
  _evRestOpen = false;
  _carTab: Record<string, string> | undefined;
  _carOps: Record<number, CarOps> | undefined;
  /** When the charge limit was last let go: the tap that ends a drag opens nothing. */
  _noTap: number | undefined;
  declare _buildEv: (it: EvItem, own: Own) => void;
  declare _evCar: (i: unknown) => Yaml | undefined;
  declare _carNow: (c: Yaml) => Ev.CarNow;
  declare _chgNow: () => Ev.ChargerNow;
  declare _evIn: (list: unknown, v: string, re: RegExp) => boolean;
  declare _evKind: (g: Yaml, st: string) => Ev.ChargerKind;
  declare _evMin: (id: unknown) => number;
  declare _evSetMin: (id: unknown, min: number) => void;
  declare _evKwh: (id: unknown) => number;
  declare _evSetKwh: (id: unknown, kwh: number) => void;
  declare _evPlanCar: () => number;
  declare _evCap: (c: Yaml, n?: Ev.CarNow) => number;
  declare _evTarget: (c: Yaml, n?: Ev.CarNow) => number;
  declare _evPlan: (target?: number) => Ev.Plan | null;
  declare _minLeft: (id: unknown) => number;
  declare _dur: (min: number) => string;
  declare _evLight: () => Ev.Light;
  declare _drawEvs: () => void;
  declare _evWindow: () => Yaml;
  declare _evSheet: (start: unknown) => Promise<void>;
  declare _evParts: () => Ev.EvParts;
  declare _priceSeries: (st: HassEntity | undefined) => Ev.PricePoint[];
  declare _priceTxt: (v: number, cfg?: Yaml) => string;
  declare _evCheapest: (all: readonly Ev.PricePoint[], fcOn?: boolean) => Ev.Cheapest;
  declare _evSpark: () => HTMLElement | null;
  declare _evPrices: (
    host: HTMLElement,
    onCar?: () => void,
    cfg?: Yaml,
    cheapest?: boolean,
  ) => () => void;
  declare _evTile: (
    host: HTMLElement,
    label: string,
    value?: string,
    sub?: string,
    id?: string | null,
    cls?: string,
  ) => (v?: string, s?: string, c?: string) => void;
  declare _unlocked: (id: string) => boolean | null;
  declare _evVal: (id: string, kind?: unknown) => string | null;
  declare _evGroups: (more: unknown) => Ev.Group[];
  declare _evMore: (
    det: HTMLDetailsElement,
    device: unknown,
    groups: readonly Ev.Group[],
    own: readonly (string | undefined)[],
  ) => () => void;
  declare _evShared: (c: Windows.Ctx) => Ev.Shared;
  declare _evPartCharger: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _evPartSession: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _evPartPrices: (c: Windows.Ctx, el: HTMLElement, x: Yaml) => Ev.Redraw | null;
  declare _evPartMode: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _evPartCost: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _evPartSettings: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _evPartMore: (c: Windows.Ctx, el: HTMLElement) => Ev.Redraw | null;
  declare _carImage: (c: Yaml) => string | null;
  declare _evCarPane: (pane: HTMLElement, c: Yaml, i: number) => Ev.Redraw;

  // ---------- the bins and the Music link, the tap log, the heating history ----------
  _mlink: (HTMLButtonElement & { _k?: string }) | undefined;
  _muMem: MusicMemory = {};
  _musicPage: MusicPage | undefined;
  _tapLog: TapLog | undefined;
  declare _buildMusicLink: () => void;
  declare _renderMusicLink: () => void;
}
