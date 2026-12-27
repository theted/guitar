import { beforeEach, describe, expect, it, vi } from "vitest";
import { playClickAt } from "./click";
import { synthesizeSound } from "./synthesis";

vi.mock("./context", () => ({ getAudioContext: () => ({}) }));
vi.mock("./synthesis", () => ({ synthesizeSound: vi.fn() }));

describe("playClickAt", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accents with a higher knock, at the time asked for", () => {
    playClickAt(1, true);
    playClickAt(2, false);
    const [accent, beat] = vi.mocked(synthesizeSound).mock.calls;
    expect(accent[2]).toBeGreaterThan(beat[2]);
    expect([accent[3], beat[3]]).toEqual([1, 2]);
  });

  it("never shares a voice with a note or with the clicks waiting around it", () => {
    // A new voice on a pitch ends the last one there (see voicesByNote)
    for (let i = 0; i < 4; i += 1) playClickAt(i, false);
    const voices = vi.mocked(synthesizeSound).mock.calls.map(([, semitone]) => semitone);
    expect(new Set(voices).size).toBe(4);
    expect(Math.max(...voices)).toBeLessThan(-200);
  });
});
