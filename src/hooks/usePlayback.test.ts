import { act, renderHook } from '@testing-library/react';
import { usePlayback } from '@/hooks/usePlayback';
import { setFormState } from '@/store';
import { scheduler } from '@/scheduler';
import { stopAllAudio, stopVoicesStartingAfter, playClickAt } from '@/audio';
import { AUDIO_LOOKAHEAD_SEC, STRUM_GAP_MS, STRUM_NOTE_MS } from '@/constants';
import { toneAnimationManager } from '@/lib/tone-animation';
import { usePlayhead } from '@/components/guitar/hooks/useBacking';

// No Web Audio in jsdom: the scheduler and audio layer are stand-ins
let audioNow = 0;
vi.mock('@/audio', () => ({
  ensureAudioInitialized: vi.fn(async () => {}),
  stopAllAudio: vi.fn(),
  stopVoicesStartingAfter: vi.fn(),
  getCurrentTime: vi.fn(() => audioNow),
  getHeardTime: vi.fn(() => audioNow),
  playClickAt: vi.fn(),
}));
vi.mock('@/scheduler', () => ({
  scheduler: {
    startPhraseSession: vi.fn(() => 1),
    strumNow: vi.fn(),
    strumBackingNow: vi.fn(),
    prepareBacking: vi.fn(),
    countIn: vi.fn(),
    stopSession: vi.fn(),
    stopAll: vi.fn(),
  },
}));

describe('usePlayback stop', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    setFormState({ scale: 'major', tone: 'e', phraseLoop: true, selectedPosition: null, bpm: 300, swing: false });
  });

  const play = async (result: { current: ReturnType<typeof usePlayback> }) => {
    await act(async () => { await result.current.togglePlay(); });
  };

  it('resets the play button every time, not just the first', async () => {
    const { result } = renderHook(() => usePlayback());

    // The old stop-signal bookkeeping swallowed the first stop after a play
    // started from idle; play → stop twice in a row covers that path
    for (let round = 0; round < 2; round += 1) {
      await play(result);
      expect(result.current.isPlaying).toBe(true);
      act(() => result.current.stopAllPlayback());
      expect(result.current.isPlaying).toBe(false);
    }
  });

  it('is safe to call while idle', () => {
    const { result } = renderHook(() => usePlayback());
    act(() => result.current.stopAllPlayback());
    expect(result.current.isPlaying).toBe(false);
  });

  it('keeps a stable identity across renders, so controls do not re-render', async () => {
    const { result, rerender } = renderHook(() => usePlayback());
    const first = result.current.stopAllPlayback;
    await play(result);
    rerender();
    expect(result.current.stopAllPlayback).toBe(first);
  });
});

describe('usePlayback live changes', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    setFormState({ scale: 'major', tone: 'e', phraseLoop: true, selectedPosition: null, bpm: 300, swing: false });
  });

  const lastSession = () => {
    const calls = vi.mocked(scheduler.startPhraseSession).mock.calls;
    const [events, , , , startIndex] = calls[calls.length - 1];
    return { events, startIndex: startIndex ?? 0, count: calls.length };
  };

  it('keeps playing through a key change, from the same step on its beat', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    const first = lastSession();
    const cutsAtPlay = vi.mocked(stopAllAudio).mock.calls.length;

    // 300 bpm = 0.2 s a step; half a second in, step 3 is next
    audioNow = AUDIO_LOOKAHEAD_SEC + 0.5;
    act(() => setFormState({ tone: 'g' }));

    expect(result.current.isPlaying).toBe(true);
    const second = lastSession();
    expect(second.count).toBe(first.count + 1);
    expect(second.startIndex).toBe(3);
    // Step 3 sounds when it was always due: no stall, no rush
    expect(second.events[3].startTimeSec).toBeCloseTo(first.events[3].startTimeSec, 6);
    // The new key, not the old one
    expect(second.events[3].abs).not.toBe(first.events[3].abs);
    // Only notes that hadn't started yet are cut
    expect(stopVoicesStartingAfter).toHaveBeenCalledWith(audioNow);
    expect(stopAllAudio).toHaveBeenCalledTimes(cutsAtPlay);
  });

  it('picks up a new tempo from the next step', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    audioNow = AUDIO_LOOKAHEAD_SEC + 0.5;
    act(() => setFormState({ bpm: 600 }));

    const { events, startIndex } = lastSession();
    expect(result.current.isPlaying).toBe(true);
    expect(events[startIndex].startTimeSec).toBeCloseTo(AUDIO_LOOKAHEAD_SEC + 0.6, 6);
    expect(events[startIndex + 1].startTimeSec - events[startIndex].startTimeSec).toBeCloseTo(0.1, 6);
  });

  it('does nothing while stopped', () => {
    renderHook(() => usePlayback());
    act(() => setFormState({ tone: 'a' }));
    expect(scheduler.startPhraseSession).not.toHaveBeenCalled();
  });
});

describe('usePlayback at the end of a single pass', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    vi.useFakeTimers();
    setFormState({
      scale: 'major', tone: 'e', phraseLoop: false, phraseDescend: true,
      selectedPosition: null, bpm: 300, swing: false,
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const sessions = () => vi.mocked(scheduler.startPhraseSession).mock.calls;

  it('lets the closing note ring instead of cutting it', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    const cutsAtPlay = vi.mocked(stopAllAudio).mock.calls.length;

    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.isPlaying).toBe(false);
    expect(stopAllAudio).toHaveBeenCalledTimes(cutsAtPlay);
  });

  it('goes round again when Loop is turned on during the last note', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    const [once] = sessions()[0];
    const closing = once[once.length - 1];

    // The run is back on the tonic it started from
    audioNow = closing.startTimeSec + 0.05;
    act(() => setFormState({ phraseLoop: true }));

    expect(sessions()).toHaveLength(2);
    const [looped, , , loopDuration, startIndex] = sessions()[1];
    // That tonic was the loop's first note: on with the second, on the next beat
    expect(looped[0].abs).toBe(closing.abs);
    expect(startIndex).toBe(1);
    expect(looped[1].startTimeSec).toBeCloseTo(closing.startTimeSec + 0.2, 6);
    expect(loopDuration).toBeCloseTo(looped.length * 0.2, 6);

    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.isPlaying).toBe(true);
  });
});

describe('usePlayback next-note cue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setFormState({
      scale: 'major', tone: 'e', phraseLoop: true, selectedPosition: null, bpm: 300, swing: false,
      flashMode: 'fret', showNextNote: true,
    });
  });

  const spies = () => ({
    cueAt: vi.spyOn(toneAnimationManager, 'cueAt'),
    cueTone: vi.spyOn(toneAnimationManager, 'cueTone'),
    cueStep: vi.spyOn(toneAnimationManager, 'cueStep'),
  });

  it('marks the next fret and phrase step for the length of the current step', () => {
    const { cueAt, cueStep } = spies();
    const { result } = renderHook(() => usePlayback());
    const [first, second] = result.current.events;
    act(() => result.current.playNote(first.abs, 240, first));
    expect(cueAt).toHaveBeenCalledWith(second.stringIndex, second.fret, 200);
    expect(cueStep).toHaveBeenCalledWith(1, 200);
  });

  it('cues the first note after the last when looping, and nothing after a single pass', () => {
    const { cueAt, cueStep } = spies();
    const { result } = renderHook(() => usePlayback());
    const looped = result.current.events;
    act(() => result.current.playNote(looped[looped.length - 1].abs, 240, looped[looped.length - 1]));
    expect(cueAt).toHaveBeenCalledWith(looped[0].stringIndex, looped[0].fret, 200);
    expect(cueStep).toHaveBeenCalledWith(0, 200);

    cueAt.mockClear();
    cueStep.mockClear();
    act(() => setFormState({ phraseLoop: false }));
    const once = result.current.events;
    act(() => result.current.playNote(once[once.length - 1].abs, 240, once[once.length - 1]));
    expect(cueAt).not.toHaveBeenCalled();
    expect(cueStep).not.toHaveBeenCalled();
  });

  it('cues by pitch when notes are not fingered', () => {
    setFormState({ flashMode: 'all' });
    const { cueAt, cueTone } = spies();
    const { result } = renderHook(() => usePlayback());
    const [first, second] = result.current.events;
    act(() => result.current.playNote(first.abs, 240, first));
    expect(cueTone).toHaveBeenCalledWith(second.abs, 200);
    expect(cueAt).not.toHaveBeenCalled();
  });

  it('cues nothing when turned off, or for a fret click', () => {
    const { cueAt, cueTone, cueStep } = spies();
    const { result } = renderHook(() => usePlayback());
    act(() => result.current.playNote(0, 300, undefined, { stringIndex: 5, fret: 0 }));
    act(() => setFormState({ showNextNote: false }));
    const [first] = result.current.events;
    act(() => result.current.playNote(first.abs, 240, first));
    expect(cueAt).not.toHaveBeenCalled();
    expect(cueTone).not.toHaveBeenCalled();
    expect(cueStep).not.toHaveBeenCalled();
  });
});

// Standard tuning at octave 4: the lowest C on the neck is abs -16 (low E
// string, fret 8). C major's ii is D F A, 2 / 5 / 9 semitones above it.
describe('usePlayback chord practice', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    setFormState({
      scale: 'major', tone: 'c', tuningName: 'Standard', strings: 6, frets: 24, startOctave: 4,
      flashMode: 'fret', phraseMode: 'thirds', phraseOctaves: 1, phraseDescend: false, phraseLoop: false,
      selectedPosition: null, positionSpan: 5, selectedChordDegree: 2, chordSevenths: false,
      arpShape: 'straight', bpm: 300, swing: false, soundType: 'marimba',
    });
  });
  afterEach(() => {
    setFormState({ selectedChordDegree: null, selectedPosition: null });
  });

  const played = (result: { current: ReturnType<typeof usePlayback> }) =>
    result.current.events.map((event) => event.abs);

  it('arpeggiates the chord instead of the pattern', () => {
    const { result } = renderHook(() => usePlayback());
    expect(played(result)).toEqual([-14, -11, -7]);
  });

  it('adds the 7th, and follows the shape', () => {
    setFormState({ chordSevenths: true });
    const { result } = renderHook(() => usePlayback());
    expect(played(result)).toEqual([-14, -11, -7, -4]);
    act(() => setFormState({ arpShape: 'skips' }));
    expect(played(result)).toEqual([-14, -7, -11, -4, -7, -2]);
  });

  it('goes back to the pattern when the chord is let go', () => {
    const { result } = renderHook(() => usePlayback());
    act(() => setFormState({ selectedChordDegree: null }));
    // Thirds in C: C E, D F, E G …
    expect(played(result).slice(0, 4)).toEqual([-16, -12, -14, -11]);
  });

  it("plays only the chord's tones in a selected position, where they lie", () => {
    // Position 2 spans frets 1–5; D F A in it, string by string
    setFormState({ selectedPosition: 2 });
    const { result } = renderHook(() => usePlayback());
    expect(result.current.events.map((event) => [event.stringIndex, event.fret])).toEqual([
      [0, 1], [0, 5], [1, 5], [2, 3], [3, 2], [4, 3], [5, 1], [5, 5],
    ]);
    expect(played(result)).toEqual([-23, -19, -14, -11, -7, -2, 1, 5]);
  });

  it('strums a picked chord from its root to the octave, low to high', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.strumChord(5); });
    // G B D G
    expect(scheduler.strumNow).toHaveBeenCalledWith(
      [-9, -5, -2, 3], STRUM_GAP_MS, STRUM_NOTE_MS, 'marimba', expect.any(Function)
    );
    act(() => setFormState({ chordSevenths: true }));
    await act(async () => { await result.current.strumChord(5); });
    // G B D F G
    expect(vi.mocked(scheduler.strumNow).mock.calls[1][0]).toEqual([-9, -5, -2, 1, 3]);
  });

  it('leaves a running arpeggio to move on to the chord by itself', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    await act(async () => { await result.current.strumChord(5); });
    expect(scheduler.strumNow).not.toHaveBeenCalled();
  });
});

// E major over two octaves from the low E, looping: up 14 notes to the top E,
// then back down
describe('usePlayback phrase direction', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setFormState({
      scale: 'major', tone: 'e', tuningName: 'Standard', strings: 6, frets: 24, startOctave: 4,
      phraseMode: 'full-scale', phraseOctaves: 2, phraseDescend: true, phraseLoop: true,
      selectedPosition: null, selectedChordDegree: null, bpm: 300, swing: false, flashMode: 'fret',
    });
  });

  it('says the way up until the top note, then the way down, and up again on the loop', () => {
    const setDirection = vi.spyOn(toneAnimationManager, 'setDirection');
    const { result } = renderHook(() => usePlayback());
    const { events } = result.current;
    expect(events[14].abs).toBe(0);
    const play = (index: number) => {
      act(() => result.current.playNote(events[index].abs, 240, events[index]));
      return setDirection.mock.calls[setDirection.mock.calls.length - 1][0];
    };
    expect(play(13)).toBe('up');
    expect(play(14)).toBe('down');
    expect(play(events.length - 1)).toBe('down');
    expect(play(0)).toBe('up');
  });

  it('shows both ways again once stopped', async () => {
    const setDirection = vi.spyOn(toneAnimationManager, 'setDirection');
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.togglePlay(); });
    act(() => result.current.stopAllPlayback());
    expect(setDirection).toHaveBeenLastCalledWith(null);
  });
});

describe('usePlayback metronome', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    setFormState({
      scale: 'major', tone: 'e', phraseLoop: true, selectedPosition: null, selectedChordDegree: null,
      bpm: 300, swing: false, clickEvery: 0, countIn: false,
    });
  });
  afterEach(() => setFormState({ clickEvery: 0, countIn: false }));

  const play = async () => {
    const hook = renderHook(() => usePlayback());
    await act(async () => { await hook.result.current.togglePlay(); });
    return hook;
  };

  it('clicks on the notes asked for, and can be turned on without restarting the phrase', async () => {
    await play();
    const calls = vi.mocked(scheduler.startPhraseSession).mock.calls;
    const [events, , , , , onScheduled] = calls[0];
    onScheduled?.(events[0], 0, 1);
    expect(playClickAt).not.toHaveBeenCalled();

    act(() => setFormState({ clickEvery: 2 }));
    expect(calls).toHaveLength(1);
    [0, 1, 2, 3].forEach((index) => onScheduled?.(events[index], 0, 1 + index));
    expect(vi.mocked(playClickAt).mock.calls).toEqual([[1, true], [3, false]]);
  });

  it('counts four clicks in on the beat, then starts the phrase', async () => {
    setFormState({ countIn: true, clickEvery: 4 }); // 300 notes a minute, four to a click: 0.8 s
    const { result } = await play();
    const [clicks, end, onCount] = vi.mocked(scheduler.countIn).mock.calls[0];
    expect(clicks.map((at) => Number((at - clicks[0]).toFixed(3)))).toEqual([0, 0.8, 1.6, 2.4]);
    expect(end).toBeCloseTo(clicks[0] + 3.2, 6);
    const [events] = vi.mocked(scheduler.startPhraseSession).mock.calls[0];
    expect(events[0].startTimeSec).toBeCloseTo(end, 6);

    act(() => onCount(3));
    expect(result.current.count).toBe(3);
    act(() => onCount(0));
    expect(result.current.count).toBeNull();

    act(() => onCount(2));
    act(() => result.current.stopAllPlayback());
    expect(result.current.count).toBeNull();
    expect(result.current.isPlaying).toBe(false);
  });

  it('starts at once without Count in', async () => {
    await play();
    expect(scheduler.countIn).not.toHaveBeenCalled();
    const [events] = vi.mocked(scheduler.startPhraseSession).mock.calls[0];
    expect(events[0].startTimeSec).toBeCloseTo(AUDIO_LOOKAHEAD_SEC, 6);
  });
});

describe('usePlayback with the backing', () => {
  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    usePlayhead.setState({ bar: 0, beat: null });
    setFormState({
      scale: 'major', tone: 'c', backing: true, progression: [1, 5, 6, 4], backingFeel: 'strummed', backingBpm: 120,
      chordSevenths: false, swing: false, phraseLoop: false, bpm: 300, clickEvery: 0, countIn: false,
      selectedPosition: null, selectedChordDegree: null, showNextNote: true,
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    setFormState({ backing: false, progression: null, clickEvery: 0, countIn: false });
  });

  const start = async () => {
    const hook = renderHook(() => usePlayback());
    await act(async () => { await hook.result.current.togglePlay(); });
    return hook.result;
  };
  const session = () => {
    const { calls } = vi.mocked(scheduler.startPhraseSession).mock;
    const [events, onNote, sound, loopSec, startIndex, onScheduled] = calls[calls.length - 1];
    return {
      events, sound, loopSec, startIndex: startIndex ?? 0,
      hear: (index: number) => act(() => onNote(0, 250, events[index])),
      schedule: (index: number, at: number) => onScheduled?.(events[index], 0, at),
    };
  };
  /** The pitch classes (C = 0) of a step */
  const heard = (index: number) =>
    [...new Set(session().events[index].backing?.map(({ abs }) => (((abs + 4) % 12) + 12) % 12))].sort((a, b) => a - b);

  it('plays the chart round and round, whatever Loop says, a chord to a bar', async () => {
    await start();
    const { events, loopSec } = session();
    // Four bars of eight eighths at 120: two seconds a bar
    expect(events).toHaveLength(32);
    expect(loopSec).toBeCloseTo(8, 9);
    expect([0, 8, 16, 24].map(heard)).toEqual([[0, 4, 7], [2, 7, 11], [0, 4, 9], [0, 5, 9]]);
  });

  it('has the first bar ready before the clock starts', async () => {
    await start();
    expect(scheduler.prepareBacking).toHaveBeenCalled();
    expect(vi.mocked(scheduler.prepareBacking).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(scheduler.startPhraseSession).mock.invocationCallOrder[0]);
  });

  it('moves the playhead a beat at a time, and stays on its bar when stopped', async () => {
    const result = await start();
    session().hear(0);
    expect(usePlayhead.getState()).toEqual({ bar: 0, beat: 0 });
    session().hear(1); // an offbeat
    expect(usePlayhead.getState()).toEqual({ bar: 0, beat: 0 });
    session().hear(12);
    expect(usePlayhead.getState()).toEqual({ bar: 1, beat: 2 });
    act(() => result.current.stopAllPlayback());
    expect(usePlayhead.getState()).toEqual({ bar: 1, beat: null });
  });

  it('announces only the notes the next chord adds, on the last beat', async () => {
    const cue = vi.spyOn(toneAnimationManager, 'cueArrival').mockImplementation(() => {});
    await start();
    session().hear(4);
    expect(cue).not.toHaveBeenCalled();
    session().hear(6);
    // C to G: the G is there already. B (E = 0: 7) is the 3rd, D (10) the 5th
    expect(cue.mock.calls).toEqual([[7, 3, 500], [10, 5, 500]]);
    cue.mockClear();
    // Round the end: F to C brings E and G
    session().hear(30);
    expect(cue.mock.calls.map(([pc]) => pc)).toEqual([0, 3]);
    cue.mockClear();
    act(() => setFormState({ showNextNote: false }));
    session().hear(6);
    expect(cue).not.toHaveBeenCalled();
  });

  it('clicks on beats, not on eighths', async () => {
    setFormState({ clickEvery: 2 });
    await start();
    for (let step = 0; step < 8; step += 1) session().schedule(step, step / 4);
    expect(vi.mocked(playClickAt).mock.calls.map(([at]) => at)).toEqual([0, 1]);
  });

  it('counts four beats in at its own tempo', async () => {
    setFormState({ countIn: true });
    await start();
    const [clicks, end] = vi.mocked(scheduler.countIn).mock.calls[0];
    expect(clicks.map((at) => at - AUDIO_LOOKAHEAD_SEC)).toEqual([0, 0.5, 1, 1.5].map((at) => expect.closeTo(at, 9)));
    expect(end).toBeCloseTo(AUDIO_LOOKAHEAD_SEC + 2, 9);
  });

  it('takes a change to the chart from the next step, in place', async () => {
    const result = await start();
    audioNow = AUDIO_LOOKAHEAD_SEC + 2.6; // the second bar, before its fourth eighth
    act(() => setFormState({ progression: [1, 4, 6, 4] }));
    expect(session().startIndex).toBe(11);
    expect(session().events[11].startTimeSec).toBeCloseTo(AUDIO_LOOKAHEAD_SEC + 2.75, 6);
    expect(heard(13)).toEqual([0, 5, 9]);
    // Emptied, there's nothing left to play
    act(() => setFormState({ progression: [] }));
    expect(result.current.isPlaying).toBe(false);
  });

  it('goes over to the phrase from its first note when switched while playing', async () => {
    const result = await start();
    expect(result.current.events).toEqual([]);
    audioNow = AUDIO_LOOKAHEAD_SEC + 2.6;
    act(() => setFormState({ backing: false }));
    expect(result.current.isPlaying).toBe(true);
    expect(session().startIndex).toBe(0);
    expect(session().events[0].backing).toBeUndefined();
    expect(session().events[0].startTimeSec).toBeCloseTo(AUDIO_LOOKAHEAD_SEC + 2.75, 6);
    expect(result.current.events.length).toBeGreaterThan(0);
    expect(usePlayhead.getState().beat).toBeNull();
  });

  it('sounds a chord as the backing plays it when it is written in, but not over the music', async () => {
    const { result } = renderHook(() => usePlayback());
    await act(async () => { await result.current.strumChord(5); });
    expect(scheduler.strumNow).not.toHaveBeenCalled();
    const [notes] = vi.mocked(scheduler.strumBackingNow).mock.calls[0];
    expect(new Set(notes.map(({ abs }) => (((abs + 4) % 12) + 12) % 12))).toEqual(new Set([7, 11, 2]));
    await act(async () => { await result.current.togglePlay(); });
    await act(async () => { await result.current.strumChord(4); });
    expect(scheduler.strumBackingNow).toHaveBeenCalledTimes(1);
  });
});
