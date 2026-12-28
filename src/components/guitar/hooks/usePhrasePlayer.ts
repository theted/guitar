import { useCallback, useEffect, useRef, useState } from "react";
import { scheduler } from "@/scheduler";
import { getCurrentTime, getHeardTime, SoundType, stopAllAudio, stopVoicesStartingAfter } from "@/audio";
import { AUDIO_LOOKAHEAD_SEC } from "@/constants";
import type { PlayNoteFn } from "@/hooks/usePlayback";
import type { PhraseEvent } from "./usePhraseEvents";

/** A change during the count-in has settled when nothing has followed it for this long */
export const RECOUNT_DELAY_MS = 300;

type UsePhrasePlayerArgs = {
  events: PhraseEvent[];
  /** Seconds per pass: from the first step to the beat after the last */
  loopDuration: number;
  loop: boolean;
  onPlayNote?: PlayNoteFn;
  soundType?: SoundType;
  /** Silences everything else (fret clicks, flashes) before a phrase starts */
  silenceOthers?: () => void;
  /** Even steps in one pass, counting a swung phrase's unpartnered last note as two */
  passSteps?: number;
  /** The phrase is swung: its steps come in pairs */
  swing?: boolean;
  /** Steps in a bar, for the backing: changes keep their place in the bar. Unset for a phrase */
  barSteps?: number;
  /** Called as each step's sound is scheduled, with steps counted since Play: the metronome */
  onStep?: (step: number, atSec: number) => void;
  /** Counts in: given the earliest the phrase could start, says when it does */
  leadIn?: (atSec: number) => number;
};

/** A phrase as it is being played: its events and where they sit on the audio clock */
export type PhraseRun = {
  events: PhraseEvent[];
  /** AudioContext time of the phrase's time zero in its first pass */
  base: number;
  /** Seconds per pass: from the first step to the beat after the last */
  passDuration: number;
  loop: boolean;
  /** Steps played before this run's time zero, in runs it carries on from */
  stepsBefore?: number;
  /** Even steps in one pass */
  passSteps?: number;
  /** Steps in a bar, when it's the backing */
  barSteps?: number;
  /** Set while counting in: when the count is over and the phrase starts */
  countInEnds?: number;
};

/**
 * The next step of a running phrase that hasn't started by `now`, and when it
 * is due. Null when a single pass has no steps left.
 */
export const nextStep = (run: PhraseRun, now: number): { index: number; at: number } | null => {
  const { events, base } = run;
  if (events.length === 0) return null;
  const period = run.loop && run.passDuration > 0 ? run.passDuration : 0;
  const elapsed = now - base;
  const cycle = period && elapsed > 0 ? Math.floor(elapsed / period) : 0;
  const cycleStart = base + cycle * period;
  const index = events.findIndex((event) => cycleStart + event.startTimeSec > now);
  if (index >= 0) return { index, at: cycleStart + events[index].startTimeSec };
  if (!period) return null;
  return { index: 0, at: cycleStart + period + events[0].startTimeSec };
};

/**
 * Where playback carries on when the phrase changes to `events` while `run`
 * plays: the next step that hasn't sounded, when it was due. A single pass
 * that has already sounded every step carries on only if the new phrase goes
 * further — it got longer, or it loops now — on the beat after its last step.
 * Null when the change leaves nothing more to play.
 */
export const resumePoint = (
  run: PhraseRun,
  now: number,
  events: PhraseEvent[],
  loop: boolean,
): { index: number; at: number } | null => {
  const next = nextStep(run, now);
  if (next) return { index: next.index < events.length ? next.index : 0, at: next.at };

  const at = run.base + run.passDuration;
  const played = run.events.length;
  if (played < events.length) return { index: played, at };
  if (!loop || events.length === 0) return null;
  // A pass that ended on the note the loop starts with (a run back down to
  // the tonic) has just played the loop's first step: go on from the second
  const endedOnFirst = events.length > 1 && run.events[played - 1].abs === events[0].abs;
  return { index: endedOnFirst ? 1 : 0, at };
};

/**
 * Where the backing carries on when it changes: like a phrase, from the next
 * step on its beat, except that it always keeps its place in the bar, however
 * many bars are left. Turning it on, or off, starts from the top.
 */
export const resumeBacking = (
  run: PhraseRun,
  now: number,
  events: PhraseEvent[],
  barSteps: number | undefined,
): { index: number; at: number } | null => {
  if (events.length === 0) return null;
  const next = nextStep(run, now) ?? { index: 0, at: run.base + run.passDuration };
  return { index: run.barSteps === barSteps ? next.index % events.length : 0, at: next.at };
};

/** Steps since Play at the step of `run` that starts at `at` (see `stepsBefore`) */
const stepsAt = (run: PhraseRun, index: number, at: number): number => {
  const pass = run.passDuration > 0
    ? Math.max(0, Math.round((at - run.base - run.events[index].startTimeSec) / run.passDuration))
    : 0;
  return (run.stepsBefore ?? 0) + pass * (run.passSteps ?? run.events.length) + index;
};

/**
 * Where the count of steps stands when a run is replaced by one that starts at
 * `index`, so a change of key or tempo doesn't move the metronome's beat. With
 * swing it's kept even, so the pairs still begin on the beat.
 */
export const stepsBeforeResume = (run: PhraseRun, now: number, index: number, swing: boolean): number => {
  const next = nextStep(run, now);
  const steps = next
    ? stepsAt(run, next.index, next.at)
    : (run.stepsBefore ?? 0) + (run.passSteps ?? run.events.length);
  const before = steps - index;
  return swing ? before + (Math.abs(before) % 2) : before;
};

/**
 * Plays the phrase. Changing it while it plays (a new key, tempo, pattern,
 * sound…) carries on from the same step on the next beat rather than
 * stopping. A single pass that plays to its end lets its last notes ring out.
 * `stop` is the one way playback ends early and silences what's sounding: it
 * is stable, safe to call while idle, and always leaves `isPlaying` false.
 */
export const usePhrasePlayer = ({
  events,
  loopDuration,
  loop,
  onPlayNote,
  soundType = "marimba",
  silenceOthers,
  passSteps = events.length,
  swing = false,
  barSteps,
  onStep,
  leadIn,
}: UsePhrasePlayerArgs) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(false);
  const schedulerSessionRef = useRef<number | null>(null);
  const runRef = useRef<PhraseRun | null>(null);
  /** Ends a single pass when it has played, or starts a count-in again */
  const timerRef = useRef<number | null>(null);
  // Bumped on every start and stop; callbacks from an older run see a stale
  // value and do nothing
  const playSessionRef = useRef<number>(0);

  const setPlaying = useCallback((playing: boolean) => {
    isPlayingRef.current = playing;
    setIsPlaying(playing);
  }, []);

  // End the current run's scheduling; what's already sounding is the caller's call
  const endRun = useCallback(() => {
    playSessionRef.current += 1;
    if (schedulerSessionRef.current != null) {
      scheduler.stopSession(schedulerSessionRef.current);
      schedulerSessionRef.current = null;
    }
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    runRef.current = null;
  }, []);

  const stop = useCallback(() => {
    endRun();
    stopAllAudio();
    setPlaying(false);
  }, [endRun, setPlaying]);

  // Start the phrase at step `fromIndex`, sounding at `at` (AudioContext time)
  const startRun = useCallback((fromIndex: number, at: number, stepsBefore = 0) => {
    endRun();
    if (events.length === 0) {
      stopAllAudio();
      setPlaying(false);
      return;
    }

    const session = playSessionRef.current + 1;
    playSessionRef.current = session;
    const base = at - events[fromIndex].startTimeSec;
    runRef.current = { events, base, passDuration: loopDuration, loop, stepsBefore, passSteps, barSteps };

    // Looping repeats this single pass natively in the scheduler — no event
    // pre-generation, and it runs until stopped instead of for a fixed window.
    schedulerSessionRef.current = scheduler.startPhraseSession(
      events.map((event) => ({ ...event, startTimeSec: base + event.startTimeSec })),
      (abs, durationMs, event) => {
        if (playSessionRef.current !== session) return;
        onPlayNote?.(abs, durationMs, event);
      },
      soundType,
      loop ? loopDuration : undefined,
      fromIndex,
      (event, pass, atSec) => onStep?.(stepsBefore + pass * passSteps + event.index, atSec),
    );

    if (!loop) {
      const last = events[events.length - 1];
      const endsInMs = (base + last.startTimeSec + last.durSec - getHeardTime()) * 1000;
      timerRef.current = window.setTimeout(() => {
        if (playSessionRef.current !== session) return;
        // Played to the end: the last notes ring out rather than being cut
        endRun();
        setPlaying(false);
      }, endsInMs + 100);
    }
  }, [endRun, events, loop, loopDuration, passSteps, barSteps, onPlayNote, onStep, soundType, setPlaying]);

  const begin = useCallback(() => {
    const at = getCurrentTime() + AUDIO_LOOKAHEAD_SEC;
    const start = leadIn && events.length > 0 ? leadIn(at) : at;
    startRun(0, start);
    if (start > at && runRef.current) runRef.current.countInEnds = start;
  }, [startRun, leadIn, events.length]);

  // A change while playing: pick up from the next step, on its beat
  useEffect(() => {
    if (!isPlayingRef.current || !runRef.current) return;
    const now = getCurrentTime();
    // Still counting in: count again, for the phrase as it is now. A dragged
    // knob changes it many times over, so wait, silent, for the last of them
    if (runRef.current.countInEnds && runRef.current.countInEnds > now) {
      const waiting = { ...runRef.current, countInEnds: Infinity };
      endRun();
      scheduler.stopAll();
      stopVoicesStartingAfter(now);
      runRef.current = waiting;
      timerRef.current = window.setTimeout(begin, RECOUNT_DELAY_MS);
      return;
    }
    const switched = runRef.current.barSteps !== barSteps;
    const resume = switched || barSteps
      ? resumeBacking(runRef.current, now, events, barSteps)
      : resumePoint(runRef.current, now, events, loop);
    // A single pass on its last note just finishes, unless the change takes
    // it further. An empty phrase still goes through startRun, which stops.
    if (!resume && events.length > 0) return;
    // Notes already scheduled for later belong to the old phrase
    stopVoicesStartingAfter(now);
    const index = resume?.index ?? 0;
    // A switch is a new beat to count from: the first bar's, or the phrase's
    const stepsBefore = switched ? 0 : stepsBeforeResume(runRef.current, now, index, swing);
    // Only sets state when the new phrase is empty and playback has to end
    startRun(index, Math.max(resume?.at ?? now, now + 0.01), stepsBefore);
    // startRun changes exactly when the phrase, its loop or its sound does
  }, [startRun, begin, endRun, events, loop, swing, barSteps]);

  const onTogglePlay = useCallback(() => {
    if (isPlaying) {
      stop();
      silenceOthers?.();
      return;
    }
    stopAllAudio();
    silenceOthers?.();
    begin();
    if (events.length > 0) setPlaying(true);
  }, [isPlaying, stop, silenceOthers, begin, events.length, setPlaying]);

  return { isPlaying, onTogglePlay, stop };
};
