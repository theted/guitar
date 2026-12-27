import { describe, expect, it } from "vitest";
import { clickOn, clicksPerMinute, countInInterval, type NotesPerClick } from "./metronome";

const pattern = (length: number, every: NotesPerClick, swing = false) =>
  Array.from({ length }, (_, step) => {
    const click = clickOn(step, every, swing);
    return click === "accent" ? "X" : click === "beat" ? "x" : ".";
  }).join("");

describe("metronome", () => {
  it.each([
    [0, "............"],
    [1, "XxxxXxxxXxxx"],
    [2, "X.x.x.x.X.x."],
    [3, "X..x..x..x.."],
    [4, "X...x...x..."],
  ] as const)("clicks every %i notes, accented in fours", (every, expected) => {
    expect(pattern(12, every)).toBe(expected);
  });

  it("only clicks on the long note of a swung pair, so the beat stays even", () => {
    expect(pattern(12, 1, true)).toBe("X.x.x.x.X.x.");
    expect(pattern(12, 2, true)).toBe(pattern(12, 2));
    expect(pattern(12, 3, true)).toBe("X.....x.....");
  });

  it("names the metronome's own tempo", () => {
    expect(clicksPerMinute(300, 4, false)).toBe(75);
    expect(clicksPerMinute(300, 3, true)).toBe(50);
    expect(clicksPerMinute(300, 0, false)).toBe(0);
  });

  it("counts in on the click, but never too fast to follow", () => {
    expect(countInInterval(0.2, 4, false)).toBeCloseTo(0.8); // 300 notes a minute, four to a click
    expect(countInInterval(0.5, 1, false)).toBeCloseTo(0.5);
    expect(countInInterval(0.2, 0, false)).toBeCloseTo(0.4);
    expect(countInInterval(0.05, 1, false)).toBeCloseTo(0.4);
    expect(countInInterval(2, 0, false)).toBeCloseTo(2);
    expect(countInInterval(0, 0, false)).toBe(0);
  });
});
