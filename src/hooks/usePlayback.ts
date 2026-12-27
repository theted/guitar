import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useFormStore } from "@/store";
import { keyToOffset, getScalePitchClasses } from "@/music";
import { getDiatonicChords, getChordArpOffsets, chordTones } from "@/theory/chords";
import { buildBacking } from "@/theory/backing";
import { mod12, relativeTo } from "@/theory/pitch";
import { getPhraseRootAbs, getPlayableOctaves } from "@/phrases";
import { scales, BEATS_PER_BAR, STEPS_PER_BAR, STEPS_PER_BEAT, STRUM_GAP_MS, STRUM_NOTE_MS } from "@/constants";
import type { PitchClass } from "@/types";
import { scheduler } from "@/scheduler";
import { stopAllAudio, ensureAudioInitialized, playClickAt } from "@/audio";
import { clickOn, countInInterval, COUNT_IN_CLICKS } from "@/theory/metronome";
import { toneAnimationManager } from "@/lib/tone-animation";
import { usePhraseEvents, type PhraseEvent } from "@/components/guitar/hooks/usePhraseEvents";
import { usePhrasePlayer } from "@/components/guitar/hooks/usePhrasePlayer";
import { useScalePositions } from "@/components/guitar/hooks/useScalePositions";
import { useFretboard } from "@/components/guitar/hooks/useFretboard";
import { describeChord, useSelectedChord } from "@/components/guitar/hooks/useSelectedChord";
import { useBacking, usePlayhead } from "@/components/guitar/hooks/useBacking";
import { phraseTurn } from "@/components/guitar/phraseCoverage";
import { fingerSequence, type FretLocation } from "@/theory/fingering";

export type PlayNoteFn = (
  absSemitone: number,
  durationMs?: number,
  /** Present for phrase playback */
  event?: PhraseEvent,
  /** The fret that was clicked, for fret clicks */
  at?: FretLocation
) => void;

const NO_EVENTS: PhraseEvent[] = [];

// Owns all playback orchestration: phrase event generation, the phrase
// player session, fretboard note flashes and the global stop signal.
export const usePlayback = () => {
  const {
    scale, tone, phraseMode, arpShape, bpm, swing, phraseOctaves, phraseDescend,
    phraseLoop, soundType, flashMode, backingFeel, backingBpm,
  } = useFormStore(useShallow((state) => ({
    scale: state.scale,
    tone: state.tone,
    phraseMode: state.phraseMode,
    arpShape: state.arpShape,
    bpm: state.bpm,
    swing: state.swing,
    phraseOctaves: state.phraseOctaves,
    phraseDescend: state.phraseDescend,
    phraseLoop: state.phraseLoop,
    soundType: state.soundType,
    flashMode: state.flashMode,
    backingFeel: state.backingFeel,
    backingBpm: state.backingBpm,
  })));

  // The number being counted before the phrase starts, or null
  const [count, setCount] = useState<number | null>(null);
  const playingTimersRef = useRef<Record<number, number>>({});
  // The phrase being played, so a note can cue the one after it. A ref, read
  // at call time like the flash settings, so playNote keeps its identity.
  const phraseRef = useRef<{ events: PhraseEvent[]; loop: boolean; turn: number }>({ events: [], loop: false, turn: 0 });

  // Everything that sounds or glows outside the phrase session itself
  const silenceOthers = useCallback(() => {
    scheduler.stopAll();
    stopAllAudio();
    Object.values(playingTimersRef.current).forEach((tid) => {
      try { window.clearTimeout(tid); } catch { /* already cleared */ }
    });
    playingTimersRef.current = {};
    toneAnimationManager.stopAll();
    setCount(null);
  }, []);

  // Flash settings are read at call time so this callback stays stable —
  // dragging the trail slider must not re-render the fretboard.
  const playNote: PlayNoteFn = useCallback((absSemitone, durationMs = 200, event, at) => {
    const { trailLength, reduceAnimations, flashMode: mode, showNextNote } = useFormStore.getState();
    // Long visual trails are an animation; honor the opt-out
    const flashMs = reduceAnimations
      ? durationMs
      : Math.max(trailLength, durationMs);
    // A phrase note is the one being played until the next step starts; it
    // then dims, so at a fast tempo the current note stands out from the trail
    const holdMs = event?.stepSec !== undefined ? Math.round(event.stepSec * 1000) : durationMs;
    const existing = playingTimersRef.current[absSemitone];
    if (existing) window.clearTimeout(existing);
    if (event?.stringIndex !== undefined && event.fret !== undefined) {
      // A fingered phrase or position practice: light up exactly the fret to play
      toneAnimationManager.flashAt(event.stringIndex, event.fret, flashMs, holdMs);
    } else if (at && mode === "fret") {
      toneAnimationManager.flashAt(at.stringIndex, at.fret, flashMs, holdMs);
    } else {
      toneAnimationManager.flashTone(absSemitone, flashMs, holdMs);
    }
    // Phrase notes also advance the phrase strip
    if (event) toneAnimationManager.flashStep(event.index, flashMs, holdMs);
    // …and say which way through the phrase it is: from the turning note on,
    // the way down (unless the phrase never comes back)
    if (event) {
      const { events, turn } = phraseRef.current;
      toneAnimationManager.setDirection(event.index >= turn && turn < events.length - 1 ? 'down' : 'up');
    }
    // …and mark the note after them for the length of this step, until it plays
    if (event && showNextNote) {
      const { events, loop } = phraseRef.current;
      const next = events[event.index + 1] ?? (loop ? events[0] : undefined);
      if (next?.stringIndex !== undefined && next.fret !== undefined) {
        toneAnimationManager.cueAt(next.stringIndex, next.fret, holdMs);
      } else if (next) {
        toneAnimationManager.cueTone(next.abs, holdMs);
      }
      if (next) toneAnimationManager.cueStep(next.index, holdMs);
    }
    const tid = window.setTimeout(() => {
      delete playingTimersRef.current[absSemitone];
    }, flashMs);
    playingTimersRef.current[absSemitone] = tid as unknown as number;
  }, []);

  const keyOffset = useMemo(() => keyToOffset(tone), [tone]);
  const pitchClasses = useMemo(() => getScalePitchClasses(scales[scale]), [scale]);
  const stepMs = Math.round(60000 / Math.max(1, bpm));

  // A selected chord is what Play practises: its tones, arpeggiated in the
  // chosen shape, through the regular phrase machinery
  const chord = useSelectedChord();
  const phrasePitchClasses = useMemo(
    () => (chord ? getChordArpOffsets(chord.tones) : pitchClasses),
    [chord, pitchClasses]
  );
  const pattern = chord ? arpShape : phraseMode;

  // Phrases are laid out on the neck that is actually on screen: they start at
  // the lowest tonic available and span no further than the top fret.
  const { lowest, highest, baseNotes, frets } = useFretboard();
  // In "fret" mode the phrase is fingered, so each note lights one fret
  const neck = useMemo(
    () => (flashMode === "fret" ? { baseNotes, frets } : null),
    [flashMode, baseNotes, frets]
  );
  const rootAbs = useMemo(() => getPhraseRootAbs(keyOffset, lowest), [keyOffset, lowest]);
  const playableOctaves = useMemo(
    () =>
      getPlayableOctaves(
        phrasePitchClasses as PitchClass[],
        pattern,
        phraseOctaves,
        phraseDescend,
        rootAbs,
        highest
      ),
    [phrasePitchClasses, pattern, phraseOctaves, phraseDescend, rootAbs, highest]
  );
  // The most this neck can hold, so the octave picker can say so
  const maxOctaves = useMemo(
    () => getPlayableOctaves(phrasePitchClasses as PitchClass[], pattern, 5, phraseDescend, rootAbs, highest),
    [phrasePitchClasses, pattern, phraseDescend, rootAbs, highest]
  );

  // Position practice replaces the abstract phrase with the box's fret path;
  // with a chord selected too, only the chord's tones in the box: its shape there
  const { activePosition } = useScalePositions();
  const path = useMemo(() => {
    if (!activePosition) return null;
    if (!chord) return activePosition.notes;
    return activePosition.notes.filter((note) => chord.tones.includes(relativeTo(note.abs, keyOffset)));
  }, [activePosition, chord, keyOffset]);

  const phrase = usePhraseEvents({
    pitchClasses: phrasePitchClasses,
    mode: pattern,
    octaves: playableOctaves,
    descend: phraseDescend,
    stepMs,
    swing,
    rootAbs,
    path,
    neck,
    loop: phraseLoop,
  });

  // The backing goes through the same player: its phrase is the chart, a step
  // to an eighth, with what the band plays on each
  const chart = useBacking();
  const chartBars = useMemo(() => chart?.bars.map((degree) => {
    const { tones, roles } = describeChord(chart.chords[degree - 1], scale, chart.sevenths);
    return { tones: tones.map((pc) => mod12(keyOffset + pc)), roles: tones.map((pc) => roles.get(pc) ?? null) };
  }) ?? null, [chart, scale, keyOffset]);
  const backing = useMemo(() => {
    if (!chartBars) return null;
    const { steps, duration } = buildBacking({ bars: chartBars.map(({ tones }) => tones), feel: backingFeel, bpm: backingBpm, swing });
    const events = steps.map(({ index, startTimeSec, stepSec, notes }): PhraseEvent => ({
      abs: 0, index, startTimeSec, stepSec, durSec: stepSec, backing: notes,
    }));
    return { events, loopDuration: duration, passSteps: events.length };
  }, [chartBars, backingFeel, backingBpm, swing]);

  const { events, loopDuration, passSteps } = backing ?? phrase;
  const loop = phraseLoop || backing !== null;

  // Layout effects, so they're current before the player restarts on new events
  useLayoutEffect(() => {
    phraseRef.current = { events, loop, turn: phraseTurn(events) };
  }, [events, loop]);
  const chartRef = useRef(chartBars);
  useLayoutEffect(() => { chartRef.current = chartBars; }, [chartBars]);

  // A step of the backing as it's heard: the chart follows the beat, the neck
  // the chord. Over the last beat before a change, the notes it will bring
  // grow in where they are, so the hand can be there first.
  const showStep: PlayNoteFn = useCallback((_abs, _durationMs, step) => {
    if (!step || step.index % STEPS_PER_BEAT !== 0) return;
    const bar = Math.floor(step.index / STEPS_PER_BAR);
    const beat = (step.index % STEPS_PER_BAR) / STEPS_PER_BEAT;
    usePlayhead.setState({ bar, beat });
    if (beat !== BEATS_PER_BAR - 1 || !useFormStore.getState().showNextNote) return;
    const bars = chartRef.current ?? [];
    const next = bars[(bar + 1) % bars.length];
    const beatMs = Math.round(60000 / useFormStore.getState().backingBpm);
    next?.tones.forEach((pc, i) => {
      if (!bars[bar]?.tones.includes(pc)) toneAnimationManager.cueArrival(pc, next.roles[i], beatMs);
    });
  }, []);

  // The metronome's settings are read as each step is scheduled, so turning it
  // on or changing its beat never interrupts the phrase
  const inBars = backing !== null;
  const onStep = useCallback((step: number, atSec: number) => {
    const { clickEvery, swing: swung } = useFormStore.getState();
    // The backing's steps are eighths, and its click counts beats
    if (inBars && step % STEPS_PER_BEAT !== 0) return;
    const click = inBars ? clickOn(step / STEPS_PER_BEAT, clickEvery, false) : clickOn(step, clickEvery, swung);
    if (click) playClickAt(atSec, click === "accent");
  }, [inBars]);

  // Four clicks on the beat the phrase will keep, with its first note marked
  // so the hand can find it
  const leadIn = useCallback((atSec: number) => {
    const { countIn, clickEvery, swing: swung, bpm: tempo, backingBpm: beats, showNextNote } = useFormStore.getState();
    scheduler.stopAll();
    if (inBars) usePlayhead.setState({ bar: 0, beat: null });
    if (!countIn) return atSec;
    const interval = inBars
      ? countInInterval(60 / beats, 1, false)
      : countInInterval(60 / Math.max(1, tempo), clickEvery, swung);
    const clicks = Array.from({ length: COUNT_IN_CLICKS }, (_, i) => atSec + i * interval);
    const start = atSec + COUNT_IN_CLICKS * interval;
    scheduler.countIn(clicks, start, (n) => {
      setCount(n || null);
      const first = phraseRef.current.events[0];
      // The first chord of the backing is on the neck already
      if (n !== 1 || !first || !showNextNote || inBars) return;
      const ms = COUNT_IN_CLICKS * interval * 1000;
      if (first.stringIndex !== undefined && first.fret !== undefined) {
        toneAnimationManager.cueAt(first.stringIndex, first.fret, ms);
      } else {
        toneAnimationManager.cueTone(first.abs, ms);
      }
      toneAnimationManager.cueStep(0, ms);
    });
    return start;
  }, [inBars]);

  const { isPlaying, onTogglePlay, stop } = usePhrasePlayer({
    events,
    loopDuration,
    loop,
    onPlayNote: inBars ? showStep : playNote,
    soundType,
    silenceOthers,
    passSteps,
    swing,
    barSteps: inBars ? STEPS_PER_BAR : undefined,
    onStep,
    leadIn,
  });

  // Stopped, the neck shows both ways through the phrase, and the chart stays
  // on the bar it got to
  useEffect(() => {
    if (!isPlaying || inBars) toneAnimationManager.setDirection(null);
    if (!isPlaying || !inBars) usePlayhead.setState({ beat: null });
  }, [isPlaying, inBars]);

  // The app-wide stop: ends the phrase (the button goes back to Play) and
  // silences everything else. Stable, and a no-op when nothing is playing.
  const stopAllPlayback = useCallback(() => {
    stop();
    silenceOthers();
  }, [stop, silenceOthers]);

  const togglePlay = useCallback(async () => {
    if (!isPlaying) {
      try {
        await ensureAudioInitialized();
      } catch (error) {
        console.error("Failed to initialize audio:", error);
        return;
      }
      backing?.events.slice(0, STEPS_PER_BAR).forEach((step) => scheduler.prepareBacking(step.backing ?? [], soundType));
    }
    onTogglePlay();
  }, [isPlaying, onTogglePlay, backing, soundType]);

  // Picking a chord sounds it: root to octave, low to high, fingered like a
  // phrase so the frets light up. Written into the chart, it sounds as the
  // backing will play it. Not while playing — a running arpeggio or chart
  // already moves on to the new chord.
  const strumChord = useCallback(async (degree: number) => {
    if (isPlaying) return;
    const { chordSevenths, flashMode: mode, soundType: sound } = useFormStore.getState();
    const picked = (chart?.chords ?? getDiatonicChords(tone, pitchClasses))[degree - 1];
    if (!picked) return;
    const tones = chordTones(picked, chordSevenths);
    try {
      await ensureAudioInitialized();
    } catch (error) {
      console.error("Failed to initialize audio:", error);
      return;
    }
    if (chart) {
      const bars = [tones.map((pc) => mod12(keyOffset + pc))];
      const { steps } = buildBacking({ bars, feel: "held", bpm: 120, swing: false });
      scheduler.strumBackingNow(steps[0].notes, sound);
      return;
    }
    const offsets = getChordArpOffsets(tones);
    const notes = [...offsets, offsets[0] + 12].map((offset) => rootAbs + offset);
    const fingering = mode === "fret" ? fingerSequence(notes, baseNotes, frets) : [];
    const locations = new Map(notes.map((abs, i) => [abs, fingering[i] ?? undefined]));
    scheduler.strumNow(notes, STRUM_GAP_MS, STRUM_NOTE_MS, sound, (abs, durMs) =>
      playNote(abs, durMs, undefined, locations.get(abs))
    );
  }, [isPlaying, chart, tone, pitchClasses, keyOffset, rootAbs, baseNotes, frets, playNote]);

  return {
    isPlaying, togglePlay, stopAllPlayback, playNote, strumChord, maxOctaves, count,
    /** The phrase, note by note; none while Play plays the backing */
    events: inBars ? NO_EVENTS : events,
  };
};
