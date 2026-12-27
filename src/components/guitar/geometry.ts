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
const BESIDE_FRETS_PX = 48 + OPEN_LANE_PX;
/** Largest dot that still reads as a dot */
const DOT_MAX_PX = 46;

/**
 * Widest a note's dot can be without touching its neighbours on the narrowest
 * fret, as a CSS length: fixed while the neck scrolls, and growing with the
 * page (a size container) once all of it fits.
 */
export const maxDot = (frets: number): string => {
  const last = Math.max(1, frets);
  const share = widthShare(last, last, last);
  const fret = `(min(100cqw, ${PAGE_MAX_PX}px) - ${BESIDE_FRETS_PX}px) * ${share.toFixed(5)}`;
  return `clamp(${minFretPx(last) - 3}px, ${fret} - 5px, ${DOT_MAX_PX}px)`;
};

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
