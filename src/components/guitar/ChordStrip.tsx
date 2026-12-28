import React, { useMemo } from 'react';
import cx from 'classnames';
import { useShallow } from 'zustand/react/shallow';
import { getScalePitchClasses } from '@/music';
import { chordLabel, chordTones, getDiatonicChords, type DiatonicChord } from '@/theory/chords';
import { namesOverChord } from '@/theory/harmony';
import { pretty } from '@/lib/notation';
import { MAX_BARS, scales, type ScaleName } from '@/constants';
import { Segmented } from '@/components/ui/segmented';
import { setFormState, useFormStore } from '@/store';
import { addBar, useBacking } from './hooks/useBacking';
import { useShownChord } from './hooks/useSelectedChord';

type Props = {
  /** Sound the chord that was just picked */
  onStrumChord?: (degree: number) => void;
  className?: string;
};

const SIZE_OPTIONS = [
  { value: 'triads', label: 'Triads', title: 'Three-note chords: root, 3rd and 5th' },
  { value: 'sevenths', label: '7ths', title: 'Four-note chords: the triad plus its 7th' },
] as const;

// "Dm7: D F A C (R ♭3 5 ♭7)"
const formula = (chord: DiatonicChord, sevenths: boolean, scale: ScaleName): string => {
  const { name } = chordLabel(chord, sevenths);
  const tones = chordTones(chord, sevenths);
  const names = namesOverChord(scale, chord);
  const intervals = tones.map((pc) => names.get(pc));
  const notes = chord.noteNames.slice(0, tones.length).map(pretty);
  return `${pretty(name)}: ${notes.join(' ')} (${intervals.join(' ')})`;
};

// The diatonic chords (I ii iii …). Selecting one practises it: the neck shows
// its tones, Play arpeggiates it (see Transport), and it sounds as it's picked.
// While Play plays the backing they are what its chart is written with: each
// one picked is the next bar, and the one being played is lit. Scales with no
// chords of their own only have them then.
const ChordStrip: React.FC<Props> = ({ onStrumChord, className }) => {
  const { scale, keyy, selectedChordDegree, sevenths } = useFormStore(useShallow((state) => ({
    scale: state.scale,
    keyy: state.tone,
    selectedChordDegree: state.selectedChordDegree,
    sevenths: state.chordSevenths,
  })));

  const pcs = useMemo(() => getScalePitchClasses(scales[scale]), [scale]);
  const diatonic = useMemo(() => getDiatonicChords(keyy, pcs), [keyy, pcs]);
  const backing = useBacking();
  const playing = useShownChord()?.chord.degree;
  const chords = backing?.chords ?? diatonic;

  if (chords.length === 0) return null;

  const full = backing !== null && backing.bars.length >= MAX_BARS;
  const pick = (degree: number) => {
    if (backing) {
      addBar(degree);
      onStrumChord?.(degree);
      return;
    }
    if (selectedChordDegree === degree) {
      setFormState({ selectedChordDegree: null });
      return;
    }
    setFormState({ selectedChordDegree: degree });
    onStrumChord?.(degree);
  };

  return (
    <div className={cx('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2', className)}>
      <span className="shrink-0 text-xs font-medium text-ink-3" title={backing ? 'Each chord you pick is the next bar of the chart' : 'The chords built on each note of the scale'}>
        {backing ? 'Add a bar' : 'Chords'}
      </span>
      <Segmented
        aria-label="Chord size"
        size="sm"
        value={sevenths ? 'sevenths' : 'triads'}
        onChange={(value) => setFormState({ chordSevenths: value === 'sevenths' })}
        options={SIZE_OPTIONS}
      />
      <div className="strip" role="group" aria-label={backing ? 'Add a bar' : 'Diatonic chords'}>
        {chords.map((chord) => {
          const active = (backing ? playing : selectedChordDegree) === chord.degree;
          const { roman, name } = chordLabel(chord, sevenths);
          return (
            <button
              key={chord.degree}
              type="button"
              aria-pressed={backing ? undefined : active}
              aria-current={backing && active ? 'true' : undefined}
              disabled={full}
              onClick={() => pick(chord.degree)}
              title={full ? `The chart is full: ${MAX_BARS} bars` : formula(chord, sevenths, scale)}
              className={cx(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors select-none',
                active
                  ? 'bg-ink text-bg'
                  : 'text-ink ring-1 ring-inset ring-line hover:bg-surface'
              )}
            >
              <span className={cx('text-xs font-semibold', active ? 'text-bg/75' : 'text-ink-3')}>
                {roman}
              </span>{' '}
              <span className="font-bold">{pretty(name)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ChordStrip;
