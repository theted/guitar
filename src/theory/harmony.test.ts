import { KEYS, scales, type ScaleName } from '@/constants';
import { getScalePitchClasses } from '@/music';
import { chordLabel, chordTones } from './chords';
import { chordSpelling, getHarmony, hasHarmony, namesOverChord } from './harmony';
import { formatNote, getDisplayTonic } from './spelling';

const names = (key: string, scale: ScaleName, sevenths = false) =>
  getHarmony(key, scale).map((chord) => chordLabel(chord, sevenths).name);

describe('getHarmony', () => {
  it('gives a seven-note scale the chords built on its own notes', () => {
    expect(names('c', 'major')).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(names('a', 'minor')).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(names('d', 'dorian')).toEqual(['Dm', 'Em', 'F', 'G', 'Am', 'Bdim', 'C']);
  });

  it('puts the chords of the scale it comes from under a five-note one', () => {
    expect(names('a', 'pentatonic')).toEqual(names('a', 'minor'));
    expect(names('c', 'pentatonic major')).toEqual(names('c', 'major'));
    expect(names('e', 'japanese')).toEqual(names('e', 'phrygian'));
    expect(names('e', 'hirajoshi')).toEqual(names('e', 'minor'));
  });

  it('puts dominant sevenths under the blues', () => {
    expect(names('a', 'blues', true)).toEqual(['A7', 'Bm7', 'C7', 'D7', 'E7', 'F7', 'G7']);
    expect(getHarmony('a', 'blues').map(({ roman }) => roman)).toEqual(['I', 'ii', '♭III', 'IV', 'V', '♭VI', '♭VII']);
    const [one] = getHarmony('a', 'blues');
    expect(one.noteNames).toEqual(['A', 'C#', 'E', 'G']);
    expect(chordTones(one, true)).toEqual([0, 4, 7, 10]);
  });

  it('has no chords for the scales that divide the octave evenly', () => {
    for (const scale of ['whole tone', 'diminished', 'chromatic', 'minor thirds', 'major thirds'] as const) {
      expect(hasHarmony(scale)).toBe(false);
      expect(getHarmony('c', scale)).toEqual([]);
    }
  });

  it('has a chord for each degree of every other scale, the first on the tonic as the title writes it', () => {
    const all = (Object.keys(scales) as ScaleName[]).filter(hasHarmony);
    expect(all).toHaveLength(19);
    for (const scale of all) for (const key of KEYS) {
      const chords = getHarmony(key, scale);
      expect(chords.map(({ degree }) => degree), `${key} ${scale}`).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(chords[0].noteNames[0], `${key} ${scale}`)
        .toBe(formatNote(getDisplayTonic(key, getScalePitchClasses(scales[scale]))));
    }
  });
});

describe('namesOverChord', () => {
  it('names every note of the scale from the chord', () => {
    const [, , , four] = getHarmony('c', 'major');
    expect(Object.fromEntries(namesOverChord('major', four))).toEqual({
      0: '5', 2: '13', 4: '7', 5: 'R', 7: '9', 9: '3', 11: '♯11',
    });
  });

  it("adds the chord's own notes where the blues scale lacks them", () => {
    const names = namesOverChord('blues', getHarmony('a', 'blues')[0]);
    // The scale's ♭3 rubs against the chord's 3
    expect([names.get(3), names.get(4), names.get(10)]).toEqual(['♭3', '3', '♭7']);
  });
});

describe('chordSpelling', () => {
  it('has the notes as the chord writes them', () => {
    expect(chordSpelling(getHarmony('a', 'blues')[0]).map(formatNote)).toEqual(['A', 'C#', 'E', 'G']);
  });
});
