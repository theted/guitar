import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Picker } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { Stepper } from '@/components/ui/stepper';
import { Slider } from '@/components/ui/slider';
import { SwitchRow } from '@/components/ui/switch-row';
import { Swatches } from '@/components/ui/swatches';
import FieldLabel from '@/components/ui/field-label';
import { tunings, concertOctave, isBassTuning, GLOW_COLORS, type TuningName } from '@/constants';
import type { ReverbSetting } from '@/audio';
import { setFormState, useFormStore, type FlashMode, type NoteColors } from '@/store';
import { TUNING_GROUP_OPTIONS } from './options';
import { SHORTCUTS, NECK_SHORTCUTS, ShortcutList } from './shortcuts';
import { useFretboard } from '@/components/guitar/hooks/useFretboard';
import { computePositions, positionAtFret, useScalePositions } from '@/components/guitar/hooks/useScalePositions';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="flex flex-col gap-4 border-t border-line px-5 py-5 first:border-t-0">
    <h3 className="type-wide text-sm font-bold text-ink">{title}</h3>
    {children}
  </section>
);

const Row: React.FC<{ label: string; htmlFor?: string; children: React.ReactNode }> = ({ label, htmlFor, children }) => (
  <div className="flex items-center justify-between gap-4">
    <FieldLabel htmlFor={htmlFor} className="text-sm font-normal text-ink">{label}</FieldLabel>
    {children}
  </div>
);

const FLASH_OPTIONS: ReadonlyArray<{ value: FlashMode; label: string }> = [
  { value: 'fret', label: 'One fret' },
  { value: 'octave', label: 'Same pitch' },
  { value: 'all', label: 'Every octave' },
];

const FLASH_HINTS: Record<FlashMode, string> = {
  fret: 'Only the fret each note is played on, fingered from the nut up.',
  octave: 'Every fret with the same pitch, across strings.',
  all: 'The note in every octave, all over the neck.',
};

const COLOR_OPTIONS: ReadonlyArray<{ value: NoteColors; label: string }> = [
  { value: 'degree', label: 'By degree' },
  { value: 'root', label: 'Root only' },
];

const COLOR_HINTS: Record<NoteColors, string> = {
  degree: 'The root, 3rd, 5th and 7th each have a colour. A selected chord is coloured from its own root.',
  root: 'Only the root stands out. A selected chord turns teal.',
};

const ROOM_OPTIONS: ReadonlyArray<{ value: ReverbSetting; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

const SPAN_OPTIONS = [4, 5, 6].map((value) => ({ value, label: `${value} frets` }));

// A tuning brings its string count, and moving between guitar and bass
// brings the instrument's register; both stay adjustable afterwards
const tuningChange = (from: TuningName, to: TuningName) => ({
  tuningName: to,
  strings: tunings[to].length,
  ...(isBassTuning(from) !== isBassTuning(to) && { startOctave: concertOctave(to) }),
});

// Set-once configuration: the instrument, and how the neck is drawn.
// Everything used while practising lives on the page itself.
const SetupControls: React.FC = () => {
  const s = useFormStore(useShallow((state) => ({
    tuningName: state.tuningName,
    strings: state.strings,
    frets: state.frets,
    startOctave: state.startOctave,
    lowAtBottom: state.lowAtBottom,
    positionSpan: state.positionSpan,
    tone: state.tone,
    scale: state.scale,
    highlightEnabled: state.highlightEnabled,
    singleStringScale: state.singleStringScale,
    flashMode: state.flashMode,
    noteColors: state.noteColors,
    leftHanded: state.leftHanded,
    trailLength: state.trailLength,
    glowColor: state.glowColor,
    showNextNote: state.showNextNote,
    fadeUnplayed: state.fadeUnplayed,
    reduceAnimations: state.reduceAnimations,
    reverb: state.reverb,
  })));

  // A new span keeps the hand where it is: the box starting at the same fret
  const { activePosition } = useScalePositions();
  const { baseNotes, frets } = useFretboard();
  const changeSpan = (span: number) => {
    const selectedPosition = activePosition
      ? positionAtFret(computePositions({ baseNotes, frets, tone: s.tone, scale: s.scale, span }), activePosition.lowFret)
      : null;
    setFormState({ positionSpan: span, selectedPosition });
  };

  return (
    <div className="flex flex-col">
      <Section title="Instrument">
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Tuning</FieldLabel>
          <Picker
            value={s.tuningName}
            onValueChange={(v) => setFormState(tuningChange(s.tuningName, v as TuningName))}
            groups={TUNING_GROUP_OPTIONS}
            aria-label="Tuning"
          />
        </div>
        <Row label="Strings">
          <Stepper aria-label="Strings" value={s.strings} min={1} max={12} onChange={(v) => setFormState({ strings: v })} />
        </Row>
        <Row label="Frets">
          <Stepper aria-label="Frets" value={s.frets} min={1} max={36} onChange={(v) => setFormState({ frets: v })} />
        </Row>
        <div className="flex flex-col gap-1.5">
          <Row label="Pitch">
            <Stepper
              aria-label="Octave"
              value={s.startOctave}
              min={0}
              max={9}
              format={(v) => `Octave ${v}`}
              onChange={(v) => setFormState({ startOctave: v })}
            />
          </Row>
          <p className="text-xs leading-snug text-ink-3">
            {s.startOctave === concertOctave(s.tuningName)
              ? `Real ${isBassTuning(s.tuningName) ? 'bass' : 'guitar'} pitch.`
              : `Octave ${concertOctave(s.tuningName)} is real ${isBassTuning(s.tuningName) ? 'bass' : 'guitar'} pitch.`}
          </p>
        </div>
        <SwitchRow
          id="leftHanded"
          label="Left-handed"
          hint="Mirror the neck, with the nut on the right."
          checked={s.leftHanded}
          onChange={(v) => setFormState({ leftHanded: v })}
        />
        <SwitchRow
          id="lowAtBottom"
          label="Low string at the bottom"
          hint="As in tab. Turn off to see the neck the way you look down at it while playing."
          checked={s.lowAtBottom}
          onChange={(v) => setFormState({ lowAtBottom: v })}
        />
      </Section>

      <Section title="Sound">
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Room</FieldLabel>
          <Segmented
            aria-label="Room"
            value={s.reverb}
            onChange={(v) => setFormState({ reverb: v })}
            options={ROOM_OPTIONS}
          />
          <p className="text-xs leading-snug text-ink-3">How much of the room you hear around each note.</p>
        </div>
      </Section>

      <Section title="Positions">
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Hand span</FieldLabel>
          <Segmented
            aria-label="Position hand span"
            value={s.positionSpan}
            onChange={changeSpan}
            options={SPAN_OPTIONS}
          />
          <p className="text-xs leading-snug text-ink-3">
            How many frets one position covers. Wider spans need fewer shifts but more stretch.
          </p>
        </div>
      </Section>

      <Section title="Display">
        <div className="flex flex-col">
          <SwitchRow
            id="highlightEnabled"
            label="Show the scale"
            hint="Turn off to test yourself on a bare neck. Played notes still light up."
            checked={s.highlightEnabled}
            onChange={(v) => setFormState({ highlightEnabled: v })}
          />
          <SwitchRow
            id="singleStringScale"
            label="Lowest string only"
            hint="Mark the scale along one string, so each note appears once."
            checked={s.singleStringScale}
            onChange={(v) => setFormState({ singleStringScale: v })}
          />
          <SwitchRow
            id="reduceAnimations"
            label="Reduce motion"
            hint="Short flashes, no hover movement."
            checked={s.reduceAnimations}
            onChange={(v) => setFormState({ reduceAnimations: v })}
          />
          <SwitchRow
            id="showNextNote"
            label="Show the next note"
            hint="A ring closes in on the next fret, landing as it plays."
            checked={s.showNextNote}
            onChange={(v) => setFormState({ showNextNote: v })}
          />
          <SwitchRow
            id="fadeUnplayed"
            label="Fade notes the phrase won't play"
            hint="Follows what lights up. While playing: the way up, then the way down."
            checked={s.fadeUnplayed}
            onChange={(v) => setFormState({ fadeUnplayed: v })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Colour the notes</FieldLabel>
          <Segmented
            aria-label="Colour the notes"
            value={s.noteColors}
            onChange={(v) => setFormState({ noteColors: v })}
            options={COLOR_OPTIONS}
          />
          <p className="text-xs leading-snug text-ink-3">{COLOR_HINTS[s.noteColors]}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>When a note plays, light up</FieldLabel>
          <Segmented
            aria-label="When a note plays, light up"
            value={s.flashMode}
            onChange={(v) => setFormState({ flashMode: v })}
            options={FLASH_OPTIONS}
          />
          <p className="text-xs leading-snug text-ink-3">{FLASH_HINTS[s.flashMode]}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="trailLength">Note glow</FieldLabel>
            <span className="tabular text-xs text-ink-2">{(s.trailLength / 1000).toFixed(1)} s</span>
          </div>
          <Slider
            id="trailLength"
            min={100}
            max={4000}
            step={50}
            value={s.trailLength}
            onChange={(v) => setFormState({ trailLength: v })}
            aria-valuetext={`${s.trailLength} milliseconds`}
          />
          <p className="text-xs leading-snug text-ink-3">How long a played note stays lit.</p>
        </div>
        <div className="flex flex-col gap-2">
          <FieldLabel>Glow colour</FieldLabel>
          <Swatches
            aria-label="Glow colour"
            value={s.glowColor}
            onChange={(v) => setFormState({ glowColor: v })}
            options={GLOW_COLORS}
          />
        </div>
      </Section>

      <Section title="Keyboard">
        <ShortcutList items={SHORTCUTS} />
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-ink-3">On the neck, after tabbing to it</p>
          <ShortcutList items={NECK_SHORTCUTS} />
        </div>
      </Section>
    </div>
  );
};

export default SetupControls;
