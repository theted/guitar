// Fret spacing for the on-screen neck. A real neck halves its fret width every
// twelve frets; that makes the upper frets too small to click, so the curve is
// flattened to halve every 24 — it still reads as a guitar, and fret 24 stays
// a comfortable target.
export const fretWeight = (fret: number): number => Math.pow(2, -(fret - 1) / 24);

const OPEN_LANE_PX = 44;
const minFretPx = (fret: number): number => Math.round(26 + 28 * fretWeight(fret));

/** CSS grid columns: the open-string lane, then one column per fret */
export const neckColumns = (frets: number): string => {
  const columns = [`${OPEN_LANE_PX}px`];
  for (let fret = 1; fret <= frets; fret += 1) {
    columns.push(`minmax(${minFretPx(fret)}px, ${fretWeight(fret).toFixed(4)}fr)`);
  }
  return columns.join(" ");
};

/** Narrowest the neck may get before it scrolls instead */
export const neckMinWidth = (frets: number): number => {
  let width = OPEN_LANE_PX;
  for (let fret = 1; fret <= frets; fret += 1) width += minFretPx(fret);
  return width;
};

/** Inlay dots: single at 3 5 7 9, double at 12, repeating every octave */
export const inlayAt = (fret: number): 0 | 1 | 2 => {
  if (fret === 0) return 0;
  const inOctave = fret % 12;
  if (inOctave === 0) return 2;
  return inOctave === 3 || inOctave === 5 || inOctave === 7 || inOctave === 9 ? 1 : 0;
};

/**
 * Share of the neck's width taken by the frets `from`–`to`, for zooming in on
 * them: showing just these frets makes the whole neck 1 / share as wide.
 */
export const widthShare = (frets: number, from: number, to: number): number => {
  let all = 0;
  let shown = 0;
  for (let fret = 1; fret <= frets; fret += 1) {
    all += fretWeight(fret);
    if (fret >= from && fret <= to) shown += fretWeight(fret);
  }
  return all > 0 && shown > 0 ? shown / all : 1;
};

/** Page margin and the open lane, which the frets don't get */
const PAGE_MAX_PX = 1680;
const PAGE_MARGIN_PX = 48;
/** Largest dot that still reads as a dot: with the whole neck in view, and close up */
const DOT_MAX_PX = 46;
const ZOOMED_DOT_MAX_PX = 88;

/** The part of the neck in view when zoomed in; fret 0 is the open strings */
export type FretWindow = { from: number; to: number };

/** Width of the page's container, less its margins and the open lane where it shows */
const fretRoom = (openLane: boolean): string =>
  `(min(100cqw, ${PAGE_MAX_PX}px) - ${PAGE_MARGIN_PX + (openLane ? OPEN_LANE_PX : 0)}px)`;

/**
 * Widest a note's dot can be without touching its neighbours on the narrowest
 * fret in view, as a CSS length: fixed while the neck scrolls, and growing with
 * the page (a size container) once all of it fits.
 */
export const maxDot = (frets: number, zoom: FretWindow | null = null): string => {
  const last = Math.max(1, zoom?.to ?? frets);
  const share = widthShare(frets, last, last) / widthShare(frets, zoom?.from ?? 1, last);
  const room = fretRoom((zoom?.from ?? 0) === 0);
  return `clamp(${minFretPx(last) - 3}px, ${room} * ${share.toFixed(5)} - 5px, ${zoom ? ZOOMED_DOT_MAX_PX : DOT_MAX_PX}px)`;
};

/** How wide the whole neck is, as a CSS length, when just the frets in `zoom` fill the page */
export const zoomedWidth = (frets: number, zoom: FretWindow): string =>
  `calc(${fretRoom(zoom.from === 0)} / ${widthShare(frets, zoom.from, zoom.to).toFixed(5)} + ${OPEN_LANE_PX}px)`;

/** A practice position with a fret to spare on either side */
export const aroundPosition = (lowFret: number, highFret: number, frets: number): FretWindow => ({
  from: Math.max(0, lowFret - 1),
  to: Math.min(frets, highFret + 1),
});

// String gauges follow the pitch a string is tuned to, as they do on a real
// instrument: a set of tens runs from .010 (E4) to .046 (E2), a bass from .045
// (G2) to .105 (E1), and one exponential passes close to all of them.
const HIGH_E_INCHES = 0.01;

/** Gauge in inches of a string tuned to `abs` semitones from E4 */
export const stringGauge = (abs: number): number => HIGH_E_INCHES * Math.exp(-0.0645 * abs);

/** How thick the string is drawn. Screens run out of lane before basses run out of string */
export const gaugePx = (abs: number): number =>
  Math.round(Math.min(8, Math.max(1.2, stringGauge(abs) * 92)) * 100) / 100;

/** Wound from the D string (D3) down; plain steel above */
export const isWound = (abs: number): boolean => abs <= -12;
