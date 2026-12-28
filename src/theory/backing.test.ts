import { buildBacking, voiceChord } from "./backing";
import { BACKING_FEELS, STEPS_PER_BAR } from "@/constants";

// Pitch classes from E: A = 5, C = 8, D = 10, E = 0, G = 3
const Am = [5, 8, 0];
const Am7 = [5, 8, 0, 3];
const G = [3, 7, 10];
const E7 = [0, 4, 7, 10];

describe("voiceChord", () => {
  it("plays a chord the way it's barred: A shape from the fifth string, E shape from the sixth", () => {
    // Semitones from E4. Am: A2 E3 A3 C4 E4
    expect(voiceChord(Am)).toEqual([-19, -12, -7, -4, 0]);
    // E7: E2 B2 D3 G♯3 B3 E4
    expect(voiceChord(E7)).toEqual([-24, -17, -14, -8, -5, 0]);
  });

  it("puts the seventh where the second root was", () => {
    // A2 E3 G3 C4 E4
    expect(voiceChord(Am7)).toEqual([-19, -12, -9, -4, 0]);
  });

  it("keeps every root on the bottom two strings, low note first, with all of the chord in it", () => {
    for (let root = 0; root < 12; root += 1) {
      const chord = [0, 3, 6, 9].map((above) => (root + above) % 12);
      const notes = voiceChord(chord);
      expect(notes[0]).toBeGreaterThanOrEqual(-24);
      expect(notes[0]).toBeLessThan(-12);
      expect([...notes].sort((a, b) => a - b)).toEqual(notes);
      expect(new Set(notes.map((abs) => (abs + 48) % 12))).toEqual(new Set(chord));
    }
  });
});

describe("buildBacking", () => {
  const build = (over: Partial<Parameters<typeof buildBacking>[0]> = {}) =>
    buildBacking({ bars: [Am, G], feel: "strummed", bpm: 120, swing: false, ...over });

  it("counts every eighth, four beats to a bar", () => {
    const { steps, duration } = build();
    expect(steps.map((step) => step.index)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(steps[1].startTimeSec).toBeCloseTo(0.25, 6);
    expect(steps[STEPS_PER_BAR].startTimeSec).toBeCloseTo(2, 6);
    expect(duration).toBeCloseTo(4, 6);
  });

  it("swings the offbeats and leaves the beats where they are", () => {
    const { steps, duration } = build({ swing: true });
    expect(steps.slice(0, 4).map((step) => Number(step.startTimeSec.toFixed(3)))).toEqual([0, 0.333, 0.5, 0.833]);
    expect(steps[1].startTimeSec + steps[1].stepSec).toBeCloseTo(steps[2].startTimeSec, 6);
    expect(duration).toBeCloseTo(4, 6);
  });

  it("strums down across the strings and back up on the offbeat, over a bass an octave below", () => {
    const [down, , , up] = build().steps;
    const guitar = down.notes.filter((note) => !note.sound);
    expect(guitar.map((note) => note.abs)).toEqual(voiceChord(Am));
    expect(guitar[1].after).toBeGreaterThan(guitar[0].after);
    expect(down.notes.find((note) => note.sound === "bass")?.abs).toBe(-31);

    const back = up.notes.filter((note) => !note.sound);
    expect(back.map((note) => note.string)).toEqual([4, 3, 2]);
    expect(back[0].level).toBeLessThan(guitar[0].level);
  });

  it.each(BACKING_FEELS.map((feel) => feel.value))("%s: no string holds two notes, or rings into another chord", (feel) => {
    for (const swing of [false, true]) {
      const bars = [Am, Am, G, E7];
      const { steps, duration } = build({ bars, feel, swing });
      const plays = steps.flatMap((step) => step.notes.map((note) => ({
        ...note, bar: Math.floor(step.index / STEPS_PER_BAR), from: step.startTimeSec + note.after,
      })));
      for (const play of plays) {
        const until = play.from + play.ring;
        expect(play.ring).toBeGreaterThan(0);
        const next = plays.filter((other) => other.string === play.string && other.from > play.from + 1e-9);
        for (const other of next) expect(until).toBeLessThanOrEqual(other.from + 1e-9);
        // Two bars of Am run together; every other chord ends with its bar
        const lift = (play.bar === 0 ? 2 : play.bar + 1) * (duration / bars.length);
        expect(until).toBeLessThanOrEqual(lift + 1e-9);
      }
    }
  });

  it("rings from the last bar into the first when they share a chord", () => {
    const { steps } = build({ bars: [Am], feel: "held" });
    const [low] = steps[0].notes.filter((note) => note.string === 0);
    expect(low.ring).toBeCloseTo(2, 6);
  });

  it("has nothing to play without bars", () => {
    expect(build({ bars: [] })).toEqual({ steps: [], duration: 0 });
  });
});
