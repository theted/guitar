import { useMemo } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { suggestedProgression, MAX_BARS, type ScaleName } from "@/constants";
import { setFormState, useFormStore, type FormState } from "@/store";
import { getHarmony, hasHarmony } from "@/theory/harmony";
import type { DiatonicChord } from "@/theory/chords";

/** Whether Play plays the backing: turned on, over a scale there are chords for */
export const backingOn = ({ backing, scale }: Pick<FormState, "backing" | "scale">): boolean =>
  backing && hasHarmony(scale);

/** The chart, a degree to a bar: the one picked, or the one that suits the scale */
export const barsOf = ({ progression, scale }: Pick<FormState, "progression" | "scale">): readonly number[] =>
  progression ?? suggestedProgression(scale).bars;

/** What to set to turn the backing on or off */
export const backingChange = (backing: boolean, scale: ScaleName, progression: FormState["progression"]): Partial<FormState> =>
  // A blues is suggested as it's known, in seventh chords
  backing && !progression && suggestedProgression(scale).sevenths ? { backing, chordSevenths: true } : { backing };

export const toggleBacking = (): void => {
  const { backing, scale, progression } = useFormStore.getState();
  if (hasHarmony(scale)) setFormState(backingChange(!backing, scale, progression));
};

type Playhead = {
  /** The bar being played, or the one last looked at: its chord is what the neck shows */
  bar: number;
  /** The beat of that bar being played, or null when stopped */
  beat: number | null;
};

/** Where the backing is. Not a setting, so kept apart from them */
export const usePlayhead = create<Playhead>(() => ({ bar: 0, beat: null }));

export type Backing = {
  /** The chords that go with the scale, by degree from 1 */
  chords: DiatonicChord[];
  /** The chart: a degree to a bar */
  bars: readonly number[];
  sevenths: boolean;
};

/** The chart and the chords it's written with, or null while Play plays phrases */
export const useBacking = (): Backing | null => {
  const { on, tone, scale, progression, sevenths } = useFormStore(useShallow((state) => ({
    on: backingOn(state),
    tone: state.tone,
    scale: state.scale,
    progression: state.progression,
    sevenths: state.chordSevenths,
  })));

  return useMemo(
    () => (on ? { chords: getHarmony(tone, scale), bars: barsOf({ progression, scale }), sevenths } : null),
    [on, tone, scale, progression, sevenths]
  );
};

const writeBars = (change: (bars: readonly number[]) => readonly number[]): void => {
  const bars = change(barsOf(useFormStore.getState()));
  if (bars.length <= MAX_BARS) setFormState({ progression: [...bars] });
};

/** Writing the chart. Each picks up where the neck should look: the bar just written */
export const addBar = (degree: number): void => {
  const { length } = barsOf(useFormStore.getState());
  writeBars((bars) => [...bars, degree]);
  showBar(Math.min(length, MAX_BARS - 1));
};

export const setBar = (bar: number, degree: number): void =>
  writeBars((bars) => bars.map((old, i) => (i === bar ? degree : old)));

export const removeBar = (bar: number): void => writeBars((bars) => bars.filter((_, i) => i !== bar));

export const clearBars = (): void => setFormState({ progression: [] });

/** Look at a bar's chord on the neck; while playing, the music decides */
export const showBar = (bar: number): void =>
  usePlayhead.setState((state) => (state.beat === null ? { bar } : state));
