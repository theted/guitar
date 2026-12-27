import { fingersOnString, fingerSequence } from './fingering';
import { getScalePositions, getStringBaseNotes } from './positions';
import { concertOctave, KEYS, scales, tunings, unisonTunings, type TuningName } from '@/constants';
import { getScalePitchClasses, keyToOffset } from '@/music';

// Standard tuning, low string first: E2 A2 D3 G3 B3 E4 (abs, E4 = 0)
const STANDARD = [-24, -19, -14, -9, -5, 0];

const sounds = (locations: ReturnType<typeof fingerSequence>, notes: number[]) =>
  locations.every((loc, i) => loc !== null && STANDARD[loc.stringIndex] + loc.fret === notes[i]);

describe('fingerSequence', () => {
  it('plays E major up two octaves in open position, as a player would', () => {
    const notes = [-24, -22, -20, -19, -17, -15, -13, -12, -10, -8, -7, -5, -3, -1, 0];
    const fingering = fingerSequence(notes, STANDARD, 24);
    expect(sounds(fingering, notes)).toBe(true);
    expect(fingering.slice(0, 8)).toEqual([
      { stringIndex: 0, fret: 0 }, { stringIndex: 0, fret: 2 }, { stringIndex: 0, fret: 4 },
      { stringIndex: 1, fret: 0 }, { stringIndex: 1, fret: 2 }, { stringIndex: 1, fret: 4 },
      { stringIndex: 2, fret: 1 }, { stringIndex: 2, fret: 2 },
    ]);
    expect(Math.max(...fingering.map((loc) => loc!.fret))).toBeLessThanOrEqual(4);
  });

  it('comes back down the same way it went up', () => {
    const up = [-24, -22, -20, -19, -17];
    const fingering = fingerSequence([...up, ...up.slice(0, -1).reverse()], STANDARD, 24);
    expect(fingering.slice(5)).toEqual(fingering.slice(0, 4).reverse());
  });

  it('shifts up the neck only when a note is out of reach', () => {
    // High E string, climbing past the first position
    const notes = [0, 2, 4, 5, 7, 9];
    const fingering = fingerSequence(notes, STANDARD, 24);
    expect(sounds(fingering, notes)).toBe(true);
    // Everything playable without leaving the nut stays there
    expect(fingering[0]).toEqual({ stringIndex: 5, fret: 0 });
    expect(fingering[2]).toEqual({ stringIndex: 5, fret: 4 });
    // Nothing is ever stretched further than the hand reaches
    const frets = fingering.map((loc) => loc!.fret).filter((fret) => fret > 0);
    expect(Math.max(...frets) - Math.min(...frets.slice(-2))).toBeLessThanOrEqual(3);
  });

  it('starts from the only place a note exists', () => {
    // A5 exists only on the top string, fret 17
    expect(fingerSequence([17], STANDARD, 24)).toEqual([{ stringIndex: 5, fret: 17 }]);
  });

  it('returns null for notes off the neck', () => {
    expect(fingerSequence([-30, 40], STANDARD, 24)).toEqual([null, null]);
  });
});

describe("fingersOnString", () => {
  it.each([
    // A finger per fret, from the box's index finger
    [[5, 7, 8], 5, [1, 3, 4]],
    [[5, 6, 8], 5, [1, 2, 4]],
    [[7, 8], 5, [3, 4]],
    [[5, 7], 5, [1, 3]],
    // The hand moves up a fret for a note at the far end of the box
    [[6, 8, 9], 5, [1, 3, 4]],
    [[7, 9], 5, [2, 4]],
    [[9], 5, [4]],
    // Three notes over five frets: a stretch
    [[5, 7, 9], 5, [1, 2, 4]],
    [[5, 8, 9], 5, [1, 3, 4]],
    // Four notes take all four fingers, however far they stretch
    [[5, 6, 7, 9], 5, [1, 2, 3, 4]],
    [[5, 7, 8, 9], 5, [1, 2, 3, 4]],
    [[5, 6, 7, 10], 5, [1, 2, 3, 4]],
    [[5, 8, 9, 10], 5, [1, 2, 3, 4]],
    // More notes than fingers: the outer ones slide a fret
    [[5, 6, 7, 8, 9], 5, [1, 2, 3, 4, 4]],
    [[5, 6, 7, 8, 9, 10], 5, [1, 1, 2, 3, 4, 4]],
    // Open strings take no finger, and the rest one per fret from the first
    [[0, 2, 3], 0, [0, 2, 3]],
    [[0, 1, 3], 0, [0, 1, 3]],
    [[0, 2, 4], 0, [0, 2, 4]],
    [[0], 0, [0]],
    [[], 5, []],
  ])("%j in a box from fret %i: %j", (frets, lowFret, expected) => {
    expect(fingersOnString(frets, lowFret)).toEqual(expected);
  });

  it("never asks for a fifth finger, or the same finger for a lower note", () => {
    for (let mask = 1; mask < 64; mask += 1) {
      const frets = [0, 1, 2, 3, 4, 5].filter((bit) => mask & (1 << bit)).map((bit) => bit + 7);
      const fingers = fingersOnString(frets, 7);
      expect(Math.min(...fingers)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...fingers)).toBeLessThanOrEqual(4);
      expect([...fingers].sort()).toEqual(fingers);
    }
  });

  it("gives every note its own finger in every position of every scale and tuning, up to four on a string", () => {
    const wrong: string[] = [];
    let boxes = 0;
    for (const tuning of Object.keys(tunings) as TuningName[]) {
      const stringBaseNotes = getStringBaseNotes(tunings[tuning], tunings[tuning].length, concertOctave(tuning), unisonTunings[tuning]);
      for (const [scale, intervals] of Object.entries(scales)) {
        for (const key of KEYS) {
          for (const span of [4, 5, 6]) {
            const positions = getScalePositions({
              stringBaseNotes, frets: 24, keyOffset: keyToOffset(key) as number, scalePcs: getScalePitchClasses(intervals), span,
            });
            for (const { lowFret, notes } of positions) {
              boxes += 1;
              stringBaseNotes.forEach((_, stringIndex) => {
                const frets = notes.filter((n) => n.stringIndex === stringIndex).map((n) => n.fret);
                const fingers = fingersOnString(frets, lowFret);
                const fretting = fingers.filter((finger) => finger > 0);
                const ok = fingers.every((finger, i) => (finger === 0) === (frets[i] === 0) && finger <= 4 && (i === 0 || finger >= fingers[i - 1]))
                  && new Set(fretting).size === Math.min(4, fretting.length);
                if (!ok) wrong.push(`${tuning}, ${key} ${scale}, span ${span}: ${frets} → ${fingers}`);
              });
            }
          }
        }
      }
    }
    expect(boxes).toBeGreaterThan(100_000);
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});
