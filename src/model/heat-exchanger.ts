/**
 * A heating unit with heat exchangers, worked out: where its parts are drawn, how fast its water
 * is shown to move, and the heat it gives.
 *
 * @packageDocumentation
 */

/** One exchanger and its circuit, in the drawing's pixels from its top. */
export interface ExchangerPlace<T> {
  /** The circuit it heats. */
  readonly circuit: T;
  /** The exchanger's top and bottom. */
  readonly top: number;
  readonly bottom: number;
  /** Where the supply comes in, and where its return goes out. */
  readonly supply: number;
  readonly return: number;
  /** The pipe out to the circuit, and the one back from it. */
  readonly out: number;
  readonly back: number;
  /** The top of the return's number. */
  readonly label: number;
}

/** Where the parts of the drawing are, in pixels. */
export interface HeatLayout<T> {
  readonly width: number;
  readonly height: number;
  /** The exchangers' left side and width. */
  readonly x: number;
  readonly w: number;
  /** The circuits' panels: their left side, width and height. */
  readonly panelX: number;
  readonly panelW: number;
  readonly panelH: number;
  /** Where the supply splits. */
  readonly split: number;
  /** The supply's pipe, and the top of its number. */
  readonly supply: number;
  readonly label: number;
  readonly exchangers: readonly ExchangerPlace<T>[];
}

/** The drawing's margin to its frame. */
const EDGE = 12;
/** The space between two exchangers. */
const GAP = 16;
/** An exchanger's height beside a panel of two rows, and what each row more adds. */
const TALL = 156;
const ROW = 16;

/**
 * The drawing's places for a width, its one or two circuits, and the most rows a circuit's panel has
 * over its valve. The first circuit's return goes out at the top, the second's at the bottom, and
 * the supply comes in between them.
 */
export function heatLayout<T>(width: number, circuits: readonly T[], rows: number): HeatLayout<T> {
  const n = circuits.length;
  const wide = width > 430;
  const panelW = wide ? 196 : 138;
  const x = wide ? 172 : 100;
  const tall = TALL + ROW * Math.max(0, rows - 2);
  const exchangers = circuits.map((circuit, i): ExchangerPlace<T> => {
    const top = EDGE + i * (tall + GAP);
    const bottom = top + tall;
    return {
      circuit,
      top,
      bottom,
      supply: i ? top + 24 : bottom - 24,
      return: i ? bottom - 24 : top + 24,
      out: top + 46,
      back: bottom - 34,
      label: i ? bottom - 86 : top + 34,
    };
  });
  const height = EDGE * 2 + n * tall + (n - 1) * GAP;
  const supply = n > 1 ? height / 2 : height - EDGE - 24;
  return {
    width,
    height,
    x,
    w: wide ? 84 : 62,
    panelX: width - 10 - panelW,
    panelW,
    panelH: tall + 4,
    split: x - 15,
    supply,
    label: supply - 58,
    exchangers,
  };
}

/** The seconds water takes from one mark to the next: fewer the more the valve is open, in %. */
export function flowSeconds(valve: number): number {
  const open = Number.isFinite(valve) ? Math.max(0, Math.min(100, valve)) : 75;
  return Math.round((2.6 - (open / 100) * 1.6) * 10) / 10;
}

/** What a flow's unit is in litres an hour. */
const LITRES_PER_HOUR: Readonly<Record<string, number>> = {
  "L/h": 1,
  "l/h": 1,
  "L/min": 60,
  "l/min": 60,
  "L/s": 3600,
  "m³/h": 1000,
  "m3/h": 1000,
  "gal/min": 227.125,
};

/** A flow in litres an hour; NaN for a unit the card does not know. */
export function litresPerHour(flow: number, unit: unknown): number {
  return flow * (LITRES_PER_HOUR[String(unit)] ?? NaN);
}

/**
 * The heat water takes up, in kW, from its flow and the temperatures after and before; NaN where
 * one is not known or the flow's unit is none the card knows.
 */
export function heatPower(
  flow: number,
  flowUnit: unknown,
  after: number,
  before: number,
  tempUnit: unknown,
): number {
  const litres = litresPerHour(flow, flowUnit);
  const kelvin = (after - before) * (tempUnit === "°F" ? 5 / 9 : 1);
  return (litres * kelvin * 4.186) / 3600;
}
