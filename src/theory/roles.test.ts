import { describe, expect, it } from "vitest";
import { noteRoles } from "./roles";
import { degreeNames } from "./intervals";
import { chordRelativeNames } from "./chords";
import { getScalePitchClasses } from "@/music";
import { scales, type ScaleName } from "@/constants";

const roles = (scale: ScaleName) => {
  const names = degreeNames(getScalePitchClasses(scales[scale]));
  return noteRoles(names).flatMap((role, index) => (role ? [`${names[index]}:${role}`] : [])).join(" ");
};

describe("noteRoles", () => {
  it.each([
    ["major", "1:1 3:3 5:5 7:7"],
    ["minor", "1:1 ♭3:3 5:5 ♭7:7"],
    ["pentatonic", "1:1 ♭3:3 5:5 ♭7:7"],
    ["pentatonic major", "1:1 3:3 5:5"],
    // The blue note is on its way to the 5th or the 4th, not a 5th itself
    ["blues", "1:1 ♭3:3 5:5 ♭7:7"],
    // …but locrian has no other 5th
    ["locrian", "1:1 ♭3:3 ♭5:5 ♭7:7"],
    ["whole tone", "1:1 3:3 ♯5:5 ♭7:7"],
    ["diminished", "1:1 3:3 5:5 ♭7:7"],
  ] as const)("%s: %s", (scale, expected) => {
    expect(roles(scale)).toBe(expected);
  });

  it("gives every scale one tonic, and no role twice", () => {
    for (const scale of Object.keys(scales) as ScaleName[]) {
      const found = noteRoles(degreeNames(getScalePitchClasses(scales[scale]))).filter((role) => role !== null);
      expect(found.filter((role) => role === 1), scale).toHaveLength(1);
      expect(new Set(found).size, scale).toBe(found.length);
    }
  });

  it("counts from the chord's root when given a chord's names", () => {
    // C major's ii, Dm7: C is the ♭7, D the root, F the ♭3, A the 5
    const names = chordRelativeNames(getScalePitchClasses(scales.major), 1);
    expect(noteRoles(names)).toEqual([7, 1, null, 3, null, 5, null]);
  });
});
