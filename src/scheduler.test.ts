import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scheduler, type PlaybackEvent } from "./scheduler";

const audio = vi.hoisted(() => ({
  currentTime: 0,
  outputLatency: 0,
  playSemitoneAt: vi.fn(),
  prepareSemitone: vi.fn(),
  playClickAt: vi.fn(),
}));

vi.mock("./audio", () => ({
  getCurrentTime: () => audio.currentTime,
  getHeardTime: () => audio.currentTime - audio.outputLatency,
  playSemitoneAt: audio.playSemitoneAt,
  prepareSemitone: audio.prepareSemitone,
  playClickAt: audio.playClickAt,
}));

const events = (...items: PlaybackEvent[]) => items;

describe("AudioScheduler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    audio.currentTime = 0;
    audio.outputLatency = 0;
    audio.playSemitoneAt.mockReset();
    audio.playClickAt.mockReset();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      window.setTimeout(() => callback(audio.currentTime * 1000), 16) as unknown as number
    );
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((handle) => {
      window.clearTimeout(handle);
    });
  });

  afterEach(() => {
    scheduler.stopAll();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("schedules phrase audio only inside the rolling lookahead window", () => {
    audio.currentTime = 10;

    scheduler.startPhraseSession(
      events(
        { abs: 0, startTimeSec: 10.0, durSec: 0.1, index: 0 },
        { abs: 2, startTimeSec: 10.1, durSec: 0.1, index: 1 },
        { abs: 4, startTimeSec: 10.2, durSec: 0.1, index: 2 }
      ),
      vi.fn(),
      "sine"
    );

    expect(audio.playSemitoneAt).toHaveBeenCalledTimes(2);
    expect(audio.playSemitoneAt).toHaveBeenNthCalledWith(1, 0, 10.0, {
      duration: 0.2,
      type: "sine",
    });
    expect(audio.playSemitoneAt).toHaveBeenNthCalledWith(2, 2, 10.1, {
      duration: 0.2,
      type: "sine",
    });

    audio.currentTime = 10.1;
    vi.advanceTimersByTime(25);

    expect(audio.playSemitoneAt).toHaveBeenCalledTimes(3);
    expect(audio.playSemitoneAt).toHaveBeenLastCalledWith(4, 10.2, {
      duration: 0.2,
      type: "sine",
    });
  });

  it("strums a chord low to high, a gap between notes, each lighting as it sounds", () => {
    audio.currentTime = 10;
    const onUiNote = vi.fn();

    scheduler.strumNow([0, 4, 7], 30, 900, "sine", onUiNote);

    // All scheduled at once, after the usual lookahead, 30 ms apart
    const calls = audio.playSemitoneAt.mock.calls;
    expect(calls.map(([abs]) => abs)).toEqual([0, 4, 7]);
    [10.03, 10.06, 10.09].forEach((when, i) => expect(calls[i][1]).toBeCloseTo(when, 6));
    expect(calls[0][2]).toEqual({ duration: 0.9, type: "sine" });

    audio.currentTime = 10.065;
    vi.advanceTimersByTime(16);
    expect(onUiNote.mock.calls.map(([abs]) => abs)).toEqual([0, 4]);
    audio.currentTime = 10.1;
    vi.advanceTimersByTime(16);
    expect(onUiNote.mock.calls.map(([abs]) => abs)).toEqual([0, 4, 7]);
  });

  it("skips stale phrase audio instead of scheduling catch-up bursts", () => {
    audio.currentTime = 10;

    scheduler.startPhraseSession(
      events(
        { abs: 0, startTimeSec: 9.4, durSec: 0.2, index: 0 },
        { abs: 2, startTimeSec: 9.6, durSec: 0.2, index: 1 },
        { abs: 4, startTimeSec: 10.1, durSec: 0.2, index: 2 }
      ),
      vi.fn(),
      "sine"
    );

    expect(audio.playSemitoneAt).toHaveBeenCalledTimes(2);
    expect(audio.playSemitoneAt.mock.calls.map(([abs]) => abs)).toEqual([2, 4]);
  });

  it("fires phrase UI callbacks when events enter the rAF timing window", () => {
    audio.currentTime = 5;
    const onUiNote = vi.fn();
    const event = { abs: 7, startTimeSec: 5.003, durSec: 0.25, index: 0, stringIndex: 2, fret: 4 };

    scheduler.startPhraseSession(events(event), onUiNote, "sine");

    expect(onUiNote).toHaveBeenCalledWith(7, 250, event);
  });

  it("lights a note when it is heard, not when it leaves the audio context", () => {
    // Bluetooth headphones: a quarter of a second behind the context's clock
    audio.outputLatency = 0.25;
    audio.currentTime = 5;
    const onUiNote = vi.fn();
    scheduler.startPhraseSession(
      events({ abs: 7, startTimeSec: 5.03, durSec: 0.2, index: 0 }),
      onUiNote,
      "sine"
    );

    audio.currentTime = 5.1;
    vi.advanceTimersByTime(16);
    expect(onUiNote).not.toHaveBeenCalled();
    audio.currentTime = 5.28;
    vi.advanceTimersByTime(16);
    expect(onUiNote).toHaveBeenCalledTimes(1);
  });

  it("picks up at the note playing after minutes in a background tab", () => {
    audio.currentTime = 10;
    const onUiNote = vi.fn();
    // Four notes a second, looping
    const phrase = Array.from({ length: 4 }, (_, index) => (
      { abs: index, startTimeSec: 10 + index * 0.25, durSec: 0.2, index }
    ));
    scheduler.startPhraseSession(phrase, onUiNote, "sine", 1);
    onUiNote.mockClear();

    // No animation frames while hidden; five minutes later the tab is back
    audio.currentTime = 310.6;
    vi.advanceTimersByTime(16);

    // Only what has just been played lights up, not 1200 notes at once
    expect(onUiNote.mock.calls.map(([abs]) => abs)).toEqual([1, 2]);
  });

  it("says when each event sounds, and in which pass of the loop, as it schedules it", () => {
    const onScheduled = vi.fn();
    const phrase = events(
      { abs: 0, startTimeSec: 1, durSec: 0.1, index: 0 },
      { abs: 2, startTimeSec: 1.1, durSec: 0.1, index: 1 }
    );
    scheduler.startPhraseSession(phrase, vi.fn(), "sine", 0.2, 0, onScheduled);
    for (let t = 0; t <= 1.2; t += 0.025) {
      audio.currentTime = t;
      vi.advanceTimersByTime(25);
    }
    const calls = onScheduled.mock.calls.map(([event, pass, at]) => [event.index, pass, Number(at.toFixed(3))]);
    expect(calls).toEqual([[0, 0, 1], [1, 0, 1.1], [0, 1, 1.2], [1, 1, 1.3]]);
  });

  it("counts in with a click a beat, each number as its click is heard", () => {
    const counted: Array<[number, number]> = [];
    scheduler.countIn([1, 1.5, 2, 2.5], 3, (n) => counted.push([n, audio.currentTime]));
    expect(audio.playClickAt.mock.calls).toEqual([[1, true], [1.5, false], [2, false], [2.5, false]]);

    for (const t of [0.9, 1, 1.5, 2, 2.5, 3, 3.5]) {
      audio.currentTime = t;
      vi.advanceTimersByTime(16);
    }
    expect(counted).toEqual([[1, 1], [2, 1.5], [3, 2], [4, 2.5], [0, 3]]);
  });

  it("stops counting when everything is stopped", () => {
    const onCount = vi.fn();
    scheduler.countIn([1, 1.5], 2, onCount);
    scheduler.stopAll();
    audio.currentTime = 5;
    vi.advanceTimersByTime(100);
    expect(onCount).not.toHaveBeenCalled();
  });

  it("triggerNow schedules a single note after the audio lookahead", () => {
    audio.currentTime = 2;
    const onUiNote = vi.fn();

    scheduler.triggerNow(5, 120, "sine", onUiNote);

    expect(audio.playSemitoneAt).toHaveBeenCalledWith(5, 2.03, {
      duration: 0.2,
      type: "sine",
    });

    audio.currentTime = 2.03;
    vi.advanceTimersByTime(16);

    expect(onUiNote).toHaveBeenCalledWith(5, 120);
  });

  it("plays a step of the backing a string at a time, and nothing on a rest", () => {
    audio.currentTime = 10;
    const strum = [
      { abs: -31, after: 0, ring: 1, level: 0.5, string: 6, sound: "bass" as const },
      { abs: -19, after: 0.02, ring: 0.9, level: 0.26, string: 0 },
    ];
    scheduler.startPhraseSession(
      events(
        { abs: 0, startTimeSec: 10, durSec: 0.1, index: 0, backing: strum },
        { abs: 0, startTimeSec: 10.1, durSec: 0.1, index: 1, backing: [] }
      ),
      vi.fn(),
      "acoustic-steel"
    );
    expect(audio.playSemitoneAt.mock.calls).toEqual([
      [-31, 10, { duration: 1, type: "bass", level: 0.5, backingString: 6 }],
      [-19, 10.02, { duration: 0.9, type: "acoustic-steel", level: 0.26, backingString: 0 }],
    ]);
  });

  it("gets every string ready before it strums a chord", () => {
    audio.prepareSemitone.mockReset();
    scheduler.strumBackingNow([{ abs: -19, after: 0, ring: 1, level: 1, string: 0 }], "piano");
    expect(audio.prepareSemitone).toHaveBeenCalledWith(-19, "piano");
    expect(audio.prepareSemitone.mock.invocationCallOrder[0]).toBeLessThan(audio.playSemitoneAt.mock.invocationCallOrder[0]);
  });
});
