import { act, renderHook } from '@testing-library/react';
import { nextStep, RECOUNT_DELAY_MS, resumeBacking, resumePoint, stepsBeforeResume, usePhrasePlayer, type PhraseRun } from './usePhrasePlayer';
import type { PhraseEvent } from './usePhraseEvents';
import { scheduler } from '@/scheduler';
import { stopAllAudio, stopVoicesStartingAfter } from '@/audio';
import { AUDIO_LOOKAHEAD_SEC } from '@/constants';

// No Web Audio in jsdom: the scheduler and audio layer are stand-ins
let audioNow = 0;
vi.mock('@/audio', () => ({
  stopAllAudio: vi.fn(),
  stopVoicesStartingAfter: vi.fn(),
  getCurrentTime: vi.fn(() => audioNow),
  getHeardTime: vi.fn(() => audioNow),
}));
vi.mock('@/scheduler', () => ({
  scheduler: {
    startPhraseSession: vi.fn(() => 1),
    stopSession: vi.fn(),
    stopAll: vi.fn(),
  },
}));

// Steps a quarter second apart (or `step`), pitches as given
const steps = (n = 4, step = 0.25, pitches?: number[]): PhraseEvent[] =>
  Array.from({ length: n }, (_, index) => ({
    abs: pitches?.[index] ?? index,
    startTimeSec: index * step,
    durSec: step + 0.04,
    index,
  }));

// Four steps starting at audio time 10, a second per pass
const run = (loop = false, events = steps()): PhraseRun => ({ events, base: 10, passDuration: events.length * 0.25, loop });

describe('nextStep', () => {
  it('starts with the first step before the phrase begins', () => {
    expect(nextStep(run(), 9.9)).toEqual({ index: 0, at: 10 });
  });

  it('finds the next step that has not started yet, and when it is due', () => {
    expect(nextStep(run(), 10.3)).toEqual({ index: 2, at: 10.5 });
    // A step exactly at `now` has started
    expect(nextStep(run(), 10.25)).toEqual({ index: 2, at: 10.5 });
  });

  it('runs out after the last step of a single pass', () => {
    expect(nextStep(run(), 10.8)).toBeNull();
  });

  it('wraps into the next pass of a loop', () => {
    expect(nextStep(run(true), 10.8)).toEqual({ index: 0, at: 11 });
    expect(nextStep(run(true), 13.6)).toEqual({ index: 3, at: 13.75 });
  });
});

describe('resumePoint', () => {
  it('carries on from the next step on its beat', () => {
    expect(resumePoint(run(), 10.3, steps(), false)).toEqual({ index: 2, at: 10.5 });
  });

  it('starts over when the phrase is now shorter than where it had got to', () => {
    expect(resumePoint(run(), 10.6, steps(2), false)).toEqual({ index: 0, at: 10.75 });
  });

  it('lets a single pass on its last note finish when nothing more is to come', () => {
    expect(resumePoint(run(), 10.8, steps(), false)).toBeNull();
    expect(resumePoint(run(), 10.8, steps(3), false)).toBeNull();
  });

  it('goes round again on the next beat when Loop comes on during the last note', () => {
    expect(resumePoint(run(), 10.8, steps(), true)).toEqual({ index: 0, at: 11 });
  });

  it('goes on into the new steps on the next beat when the phrase gets longer', () => {
    expect(resumePoint(run(), 10.8, steps(7), false)).toEqual({ index: 4, at: 11 });
  });

  it('does not repeat the tonic a descending pass just ended on', () => {
    // Up and back down; looping drops the closing tonic, which has just sounded
    const once = steps(5, 0.25, [0, 2, 4, 2, 0]);
    const looped = steps(4, 0.25, [0, 2, 4, 2]);
    expect(resumePoint(run(false, once), 11.05, looped, true)).toEqual({ index: 1, at: 11.25 });
  });
});

describe('resumeBacking', () => {
  // Three bars of four steps, playing the second step of the third bar
  const bars = (n: number) => steps(n * 4);
  const playing = { ...run(true, bars(3)), barSteps: 4 };

  it('carries on from the next step on its beat', () => {
    expect(resumeBacking(playing, 12.3, bars(3), 4)).toEqual({ index: 10, at: 12.5 });
  });

  it('keeps its place in the bar when the bar it was in is gone', () => {
    expect(resumeBacking(playing, 12.3, bars(2), 4)).toEqual({ index: 2, at: 12.5 });
  });

  it('starts from the top when it takes over from a phrase, and the other way round', () => {
    expect(resumeBacking(run(true), 10.3, bars(3), 4)).toEqual({ index: 0, at: 10.5 });
    expect(resumeBacking(playing, 12.3, steps(), undefined)).toEqual({ index: 0, at: 12.5 });
    // A single pass on its last note: when that note is over
    expect(resumeBacking(run(false), 10.8, bars(3), 4)).toEqual({ index: 0, at: 11 });
  });

  it('has nowhere to go on an empty chart', () => {
    expect(resumeBacking(playing, 12.3, [], 4)).toBeNull();
  });
});

describe('stepsBeforeResume', () => {
  // The metronome counts steps from Play; a change mid-phrase must not move its beat
  const at = (now: number, r: PhraseRun, index?: number, swing = false) => {
    const next = nextStep(r, now);
    return stepsBeforeResume(r, now, index ?? next?.index ?? 0, swing);
  };

  it('is nothing while the first pass carries on from the same step', () => {
    expect(at(10.3, run())).toBe(0);
  });

  it('counts the passes already played, and what earlier runs counted', () => {
    expect(at(13.6, run(true))).toBe(12); // step 3 of the fourth pass is the 16th
    expect(at(13.6, { ...run(true), stepsBefore: 5 })).toBe(17);
  });

  it('keeps the count when the new phrase starts from another step', () => {
    // Step 2 was next, and the new phrase starts over: its first step is the third
    expect(at(10.3, run(), 0)).toBe(2);
    // Past the end of a single pass
    expect(at(10.8, run(), 0)).toBe(4);
  });

  it('stays on whole pairs with swing', () => {
    expect(at(10.1, run(), 0, true)).toBe(2);
    expect(at(10.3, run(), 0, true)).toBe(2);
  });
});

describe('usePhrasePlayer', () => {
  type Props = Parameters<typeof usePhrasePlayer>[0];
  const STEP = 0.2;
  const start = AUDIO_LOOKAHEAD_SEC;

  beforeEach(() => {
    audioNow = 0;
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const render = (props: Partial<Props> = {}) => {
    const initialProps: Props = { events: steps(4, STEP), loopDuration: 4 * STEP, loop: false, ...props };
    const hook = renderHook((p: Props) => usePhrasePlayer(p), { initialProps });
    act(() => hook.result.current.onTogglePlay());
    return { ...hook, props: initialProps };
  };

  const sessions = () => vi.mocked(scheduler.startPhraseSession).mock.calls;
  const lastSession = () => {
    const [events, , , loopDuration, startIndex] = sessions()[sessions().length - 1];
    return { events, loopDuration, startIndex: startIndex ?? 0 };
  };
  // The last of four steps starts at start + 0.6
  const duringLastNote = () => { audioNow = start + 3 * STEP + 0.05; };
  const toTheEnd = () => act(() => { vi.advanceTimersByTime(5000); });

  it('lets the last notes ring out when a single pass plays to its end', () => {
    const { result } = render();
    expect(result.current.isPlaying).toBe(true);
    expect(stopAllAudio).toHaveBeenCalledTimes(1); // clearing the way at play

    toTheEnd();
    expect(result.current.isPlaying).toBe(false);
    expect(scheduler.stopSession).toHaveBeenCalled();
    // Ending is not stopping: nothing sounding is cut
    expect(stopAllAudio).toHaveBeenCalledTimes(1);
  });

  it('silences what is sounding when stopped', () => {
    const { result } = render();
    act(() => result.current.stop());
    expect(result.current.isPlaying).toBe(false);
    expect(stopAllAudio).toHaveBeenCalledTimes(2);
  });

  it('silences when the phrase becomes empty', () => {
    const { result, rerender, props } = render();
    duringLastNote();
    act(() => rerender({ ...props, events: [] }));
    expect(result.current.isPlaying).toBe(false);
    expect(stopAllAudio).toHaveBeenCalledTimes(2);
  });

  it('keeps going when Loop is turned on during the last note', () => {
    const { result, rerender, props } = render();
    duringLastNote();
    act(() => rerender({ ...props, loop: true }));

    expect(sessions()).toHaveLength(2);
    const { events, loopDuration, startIndex } = lastSession();
    expect(loopDuration).toBeCloseTo(4 * STEP, 9);
    expect(startIndex).toBe(0);
    // On the beat after the last step, where a fifth note would have been
    expect(events[0].startTimeSec).toBeCloseTo(start + 4 * STEP, 9);

    toTheEnd();
    expect(result.current.isPlaying).toBe(true);
  });

  it('plays on into new steps when the phrase gets longer during its last note', () => {
    const { result, rerender, props } = render();
    duringLastNote();
    act(() => rerender({ ...props, events: steps(6, STEP), loopDuration: 6 * STEP }));

    const { events, startIndex } = lastSession();
    expect(startIndex).toBe(4);
    expect(events[4].startTimeSec).toBeCloseTo(start + 4 * STEP, 9);
    expect(result.current.isPlaying).toBe(true);

    toTheEnd();
    expect(result.current.isPlaying).toBe(false);
  });

  it('just finishes when a change during the last note takes it no further', () => {
    const { result, rerender, props } = render();
    duringLastNote();
    act(() => rerender({ ...props, soundType: 'organ' }));
    expect(sessions()).toHaveLength(1);
    expect(stopVoicesStartingAfter).not.toHaveBeenCalled();

    toTheEnd();
    expect(result.current.isPlaying).toBe(false);
    expect(stopAllAudio).toHaveBeenCalledTimes(1);
  });

  it('counts steps across passes and changes, so the metronome keeps its beat', () => {
    const onStep = vi.fn();
    const phrase = steps(3, STEP);
    const { rerender, props } = render({ events: phrase, loopDuration: 3 * STEP, loop: true, onStep });
    const schedule = (index: number, pass: number, at: number) => sessions()[sessions().length - 1][5]?.(phrase[index], pass, at);
    schedule(2, 0, 1);
    schedule(0, 1, 2);
    expect(onStep.mock.calls).toEqual([[2, 1], [3, 2]]);

    // In the second pass, a change of sound resumes from step 1 there: the fifth in all
    audioNow = start + 3 * STEP + 0.05;
    act(() => rerender({ ...props, soundType: 'organ' }));
    expect(lastSession().startIndex).toBe(1);
    schedule(1, 0, 3);
    expect(onStep).toHaveBeenLastCalledWith(4, 3);
  });

  it('waits for the count-in, and counts again when the phrase changes during it', () => {
    const leadIn = vi.fn((at: number) => at + 2);
    const { result, rerender, props } = render({ leadIn });
    expect(result.current.isPlaying).toBe(true);
    expect(lastSession().events[0].startTimeSec).toBeCloseTo(start + 2, 9);

    audioNow = 1;
    act(() => rerender({ ...props, events: steps(4, 0.5), loopDuration: 2 }));
    // Silent at once, and counted again when the change has settled
    expect(stopVoicesStartingAfter).toHaveBeenCalledWith(1);
    expect(scheduler.stopAll).toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(RECOUNT_DELAY_MS); });
    expect(leadIn).toHaveBeenCalledTimes(2);
    expect(lastSession().events[0].startTimeSec).toBeCloseTo(1 + start + 2, 9);

    // Once the phrase is under way, a change carries on without counting
    audioNow = 1 + start + 2 + 0.1;
    act(() => rerender({ ...props, events: steps(4, 0.25), loopDuration: 1 }));
    expect(leadIn).toHaveBeenCalledTimes(2);
    expect(lastSession().startIndex).toBe(1);
  });

  it('counts in once more, not once a step, when the tempo is dragged during the count', () => {
    const leadIn = vi.fn((at: number) => at + 2);
    const { result, rerender, props } = render({ leadIn });
    for (let i = 1; i <= 20; i += 1) {
      audioNow = i * 0.15; // well past where the first count would have ended
      act(() => {
        rerender({ ...props, events: steps(4, 0.2 + i / 100), loopDuration: 1 });
        vi.advanceTimersByTime(150);
      });
    }
    expect(leadIn).toHaveBeenCalledTimes(1);
    expect(sessions()).toHaveLength(1);
    expect(result.current.isPlaying).toBe(true);

    act(() => { vi.advanceTimersByTime(RECOUNT_DELAY_MS); });
    expect(leadIn).toHaveBeenCalledTimes(2);
    expect(lastSession().events[1].startTimeSec - lastSession().events[0].startTimeSec).toBeCloseTo(0.4, 9);
  });

  it('stays stopped when stopped before the count starts again', () => {
    const leadIn = vi.fn((at: number) => at + 2);
    const { result, rerender, props } = render({ leadIn });
    audioNow = 1;
    act(() => rerender({ ...props, events: steps(4, 0.5), loopDuration: 2 }));
    act(() => result.current.stop());
    toTheEnd();
    expect(result.current.isPlaying).toBe(false);
    expect(leadIn).toHaveBeenCalledTimes(1);
  });
});
