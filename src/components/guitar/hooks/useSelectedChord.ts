import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { getScalePitchClasses } from "@/music";
import { chordLabel, chordTones, getDiatonicChords, type DiatonicChord } from "@/theory/chords";
import { chordSpelling, getHarmony, namesOverChord } from "@/theory/harmony";
import { noteRoles, type NoteRole } from "@/theory/roles";
import type { SpelledNote } from "@/theory/spelling";
import { scales, type KeyName, type ScaleName } from "@/constants";
import { useFormStore } from "@/store";
import type { PitchClass } from "@/types/music";
import { backingOn, barsOf, usePlayhead } from "./useBacking";

export type SelectedChord = {
  chord: DiatonicChord;
  /** Roman numeral and name as shown, triad or 7th: { roman: "ii7", name: "Dm7" } */
  roman: string;
  name: string;
  /** The chord's tones relative to the key tonic, root first */
  tones: PitchClass[];
  /** Relative pitch class of the chord's root */
  root: PitchClass;
  /** Each scale note named from the chord's root: R, ♭3, 5, ♭7, 9, 11, 13 …,
   * and the chord's own notes outside the scale, if it has any */
  labels: ReadonlyMap<number, string>;
  /** Which of them are the coloured ones, counted from the chord's root */
  roles: ReadonlyMap<number, NoteRole | null>;
  /** The chord's notes as it writes them */
  spelling: readonly SpelledNote[];
};

export const describeChord = (chord: DiatonicChord, scale: ScaleName, sevenths: boolean): SelectedChord => {
  const labels = namesOverChord(scale, chord);
  const roles = noteRoles([...labels.values()]);
  return {
    chord,
    ...chordLabel(chord, sevenths),
    tones: chordTones(chord, sevenths),
    root: chord.pcs[0],
    labels,
    roles: new Map([...labels.keys()].map((pc, index) => [pc, roles[index]])),
    spelling: chordSpelling(chord),
  };
};

/** The chord on `degree` (1-based) of the scale, or null when there's none */
export const selectChord = (
  tone: KeyName,
  scale: ScaleName,
  degree: number | null,
  sevenths: boolean
): SelectedChord | null => {
  if (degree == null) return null;
  // A stale degree, or a scale without diatonic chords: nothing selected
  const chord = getDiatonicChords(tone, getScalePitchClasses(scales[scale]))[degree - 1];
  return chord ? describeChord(chord, scale, sevenths) : null;
};

/**
 * The diatonic chord being practised, or null. One memoized object, so the
 * neck, legend, transport and playback all agree on it and memoized
 * components only re-render when it actually changes.
 */
export const useSelectedChord = (): SelectedChord | null => {
  const { scale, tone, degree, sevenths } = useFormStore(useShallow((state) => ({
    scale: state.scale,
    tone: state.tone,
    degree: state.selectedChordDegree,
    sevenths: state.chordSevenths,
  })));

  return useMemo(() => selectChord(tone, scale, degree, sevenths), [scale, tone, degree, sevenths]);
};

/**
 * The chord on show: the backing's, bar by bar, or the one being practised.
 * What the neck, the legend and the labels go by. The same object for as long
 * as the chord lasts, so nothing re-renders between chord changes.
 */
export const useShownChord = (): SelectedChord | null => {
  const practised = useSelectedChord();
  const bar = usePlayhead((state) => state.bar);
  // The chord in the bar, or the last one left after bars were taken out
  const { on, degree, tone, scale, sevenths } = useFormStore(useShallow((state) => {
    const bars = barsOf(state);
    return {
      on: backingOn(state),
      degree: bars[Math.min(bar, bars.length - 1)] ?? null,
      tone: state.tone,
      scale: state.scale,
      sevenths: state.chordSevenths,
    };
  }));

  const backing = useMemo(() => {
    const chord = on && degree != null ? getHarmony(tone, scale)[degree - 1] : undefined;
    return chord ? describeChord(chord, scale, sevenths) : null;
  }, [on, degree, tone, scale, sevenths]);

  return on ? backing : practised;
};
