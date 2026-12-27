import React from 'react';
import cx from 'classnames';
import { ChevronUp, Minus, Pause, Play, Plus, Volume2, VolumeX, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Picker } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { Knob } from '@/components/ui/knob';
import { LampSwitch } from '@/components/ui/lamp-switch';
import { ARP_SHAPE_GROUPS, PATTERN_GROUPS, SOUND_GROUPS } from '@/components/controls/options';
import { setFormState, useFormStore } from '@/store';
import { useScalePositions } from '@/components/guitar/hooks/useScalePositions';
import { useSelectedChord } from '@/components/guitar/hooks/useSelectedChord';
import { pretty } from '@/lib/notation';
import PhraseStrip from '@/components/guitar/PhraseStrip';
import type { PhraseEvent } from '@/components/guitar/hooks/usePhraseEvents';
import { ARP_SHAPES, TEMPO, clampTempo, type ArpShape, type PhraseMode } from '@/constants';
import type { SoundType } from '@/audio';
import { NOTES_PER_CLICK, clicksPerMinute, type NotesPerClick } from '@/theory/metronome';

type TransportProps = {
  isPlaying: boolean;
  onTogglePlay: () => void;
  /** The phrase Play runs, shown note by note above the controls */
  events?: PhraseEvent[];
  /** How many octaves of the pattern fit on the neck */
  maxOctaves?: number;
  /** Stand view: play, the phrase and the tempo in one thin row, the rest on request */
  compact?: boolean;
  /** The number being counted in, or null */
  count?: number | null;
};

const OCTAVE_OPTIONS = [1, 2, 3, 4, 5].map((value) => ({
  value,
  label: String(value),
  title: `${value} octave${value > 1 ? 's' : ''}`,
}));

const CLICK_NAMES: Record<NotesPerClick, string> = {
  0: 'off',
  1: 'every note',
  2: 'every 2 notes',
  3: 'every 3 notes',
  4: 'every 4 notes',
};
const CLICK_GROUPS = [{
  options: NOTES_PER_CLICK.map((value) => ({ value: String(value), label: CLICK_NAMES[value] })),
}];

const Control: React.FC<{ label: string; htmlFor?: string; children: React.ReactNode; className?: string }> = ({
  label, htmlFor, children, className,
}) => (
  <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
    <label htmlFor={htmlFor} className="text-xs font-medium text-ink-3">{label}</label>
    {children}
  </div>
);

// What a selection is practising, in place of the pattern it replaces, with a
// way back out
const PracticeChip: React.FC<{
  label: string;
  className?: string;
  clearLabel: string;
  clearTitle: string;
  onClear: () => void;
  children: React.ReactNode;
}> = ({ label, className, clearLabel, clearTitle, onClear, children }) => (
  <Control label={label} className={className}>
    <div className="flex h-10 items-center justify-between gap-2 rounded-lg bg-surface pl-3 pr-1 ring-1 ring-inset ring-line">
      <span className="truncate text-sm">{children}</span>
      <button
        type="button"
        onClick={onClear}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink-2 transition-colors hover:bg-raised hover:text-ink"
        aria-label={clearLabel}
        title={clearTitle}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  </Control>
);

const TempoStep: React.FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({ label, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={`${label} (${label === 'Faster' ? '↑' : '↓'})`}
    className="grid h-10 w-8 shrink-0 place-items-center rounded-md text-ink-2 transition-colors hover:bg-surface hover:text-ink"
  >
    {children}
  </button>
);

const TempoStepper: React.FC<{ bpm: number }> = ({ bpm }) => (
  <div className="flex shrink-0 items-center">
    <TempoStep label="Slower" onClick={() => setFormState({ bpm: clampTempo(bpm - TEMPO.STEP) })}>
      <Minus className="h-4 w-4" />
    </TempoStep>
    <span className="type-wide tabular min-w-[3.4rem] text-center text-2xl font-extrabold leading-none">
      {bpm}
    </span>
    <TempoStep label="Faster" onClick={() => setFormState({ bpm: clampTempo(bpm + TEMPO.STEP) })}>
      <Plus className="h-4 w-4" />
    </TempoStep>
  </div>
);

// Everything about *playing*: what to play, how fast, and what it sounds like.
// Changes apply while playing: the phrase carries on from the same step with
// the new pattern, tempo or sound (see usePhrasePlayer).
const Transport: React.FC<TransportProps> = ({ isPlaying, onTogglePlay, events = [], maxOctaves = 5, compact = false, count = null }) => {
  const {
    phraseMode, arpShape, phraseOctaves, phraseDescend, phraseLoop, swing, bpm, soundType,
    volume, muted, clickEvery, countIn,
  } = useFormStore(useShallow((state) => ({
    phraseMode: state.phraseMode,
    arpShape: state.arpShape,
    phraseOctaves: state.phraseOctaves,
    phraseDescend: state.phraseDescend,
    phraseLoop: state.phraseLoop,
    swing: state.swing,
    bpm: state.bpm,
    soundType: state.soundType,
    volume: state.volume,
    muted: state.muted,
    clickEvery: state.clickEvery,
    countIn: state.countIn,
  })));

  // On phones only play and pattern show until the rest is asked for
  const [expanded, setExpanded] = React.useState(false);
  const more = expanded ? undefined : compact ? 'hidden' : 'max-sm:hidden';
  const brief = compact && !expanded;
  // Position practice plays the box itself, so pattern and range don't apply:
  // they make way for what is being practised and a way back to patterns. A
  // chord swaps the pattern for its arpeggio shape; with a position too, the
  // chord's tones in the box are played as they lie.
  const { activePosition } = useScalePositions();
  const chord = useSelectedChord();
  const shapeTitle = ARP_SHAPES.find((shape) => shape.value === arpShape)?.title;

  return (
    <div className="guard pt-1.5 pb-[env(safe-area-inset-bottom)]">
      {events.length > 0 && !brief && (
        <div className="mx-auto max-w-[1680px] px-4 pt-1.5 sm:px-6">
          <PhraseStrip events={events} />
        </div>
      )}
      {/* What to play, how fast, and how it sounds, left to right */}
      <div
        className={cx(
          'mx-auto flex max-w-[1680px] gap-x-4 px-4 sm:max-[72rem]:gap-x-3 sm:px-6',
          brief ? 'items-center py-1' : 'flex-wrap items-end gap-y-3 pt-2 pb-3'
        )}
      >
        <button
          type="button"
          onClick={onTogglePlay}
          className={cx('play-button', brief && 'play-button-small')}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          aria-keyshortcuts="Space"
        >
          {count
            ? <span className="type-wide text-2xl font-extrabold leading-none">{count}</span>
            : isPlaying
            ? <Pause className="h-6 w-6" fill="currentColor" />
            : <Play className="ml-0.5 h-6 w-6" fill="currentColor" />}
        </button>

        {brief && (
          <>
            <div className="min-w-0 flex-1">
              <PhraseStrip events={events} />
            </div>
            <TempoStepper bpm={bpm} />
          </>
        )}

        {!brief && chord && (
          <PracticeChip
            label="Arpeggio"
            className="w-0 grow sm:w-40 sm:grow-0"
            onClear={() => setFormState({ selectedChordDegree: null })}
            clearLabel={activePosition ? 'Stop practising this chord and play the whole position' : 'Stop practising this chord and play patterns'}
            clearTitle={activePosition ? 'Back to the whole position' : 'Back to patterns'}
          >
            <span className="text-ink-3">{chord.roman}</span>
            <span className="font-semibold"> {pretty(chord.name)}</span>
          </PracticeChip>
        )}

        {!brief && activePosition && (
          <PracticeChip
            label={chord ? 'In position' : 'Practising'}
            className="w-0 grow sm:w-52 sm:grow-0"
            onClear={() => setFormState({ selectedPosition: null })}
            clearLabel={chord ? 'Play this chord over the whole neck' : 'Stop practising this position and play patterns'}
            clearTitle={chord ? 'Over the whole neck' : 'Back to patterns'}
          >
            <span className="font-semibold">Position {activePosition.index}</span>
            <span className="tabular text-ink-3">, frets {activePosition.lowFret}–{activePosition.highFret}</span>
          </PracticeChip>
        )}

        {!brief && !chord && !activePosition && (
          <Control label="Pattern" className="w-0 grow sm:w-36 sm:grow-0 sm:max-[72rem]:w-32 min-[85rem]:w-44">
            <Picker
              value={phraseMode}
              onValueChange={(v) => setFormState({ phraseMode: v as PhraseMode })}
              groups={PATTERN_GROUPS}
              aria-label="Pattern"
            />
          </Control>
        )}

        {chord && !activePosition && (
          <Control label="Shape" className={cx('w-32', more)}>
            <Picker
              value={arpShape}
              onValueChange={(v) => setFormState({ arpShape: v as ArpShape })}
              groups={ARP_SHAPE_GROUPS}
              aria-label="Arpeggio shape"
              title={shapeTitle}
            />
          </Control>
        )}

        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          aria-controls="transport-more"
          className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink-2 ring-1 ring-inset ring-line', !compact && 'sm:hidden')}
          aria-label={expanded ? 'Fewer playback controls' : 'More playback controls'}
        >
          <ChevronUp className={cx('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
        </button>
        {/* On a phone the first row stays as it was, and the rest opens under it */}
        {expanded && <div className="-mt-3 basis-full sm:hidden" />}

        {!activePosition && (
          <Control label="Octaves" className={more}>
            <Segmented
              aria-label="Octaves"
              className="sm:max-[72rem]:[&>button]:px-2"
              value={Math.min(phraseOctaves, maxOctaves)}
              onChange={(value) => setFormState({ phraseOctaves: value })}
              options={OCTAVE_OPTIONS.map((option) =>
                option.value > maxOctaves
                  ? { ...option, disabled: true, title: `Only ${maxOctaves} octave${maxOctaves > 1 ? 's' : ''} of this pattern fit on the neck` }
                  : option
              )}
            />
          </Control>
        )}

        <div id="transport-more" className={brief ? 'hidden' : cx('flex flex-wrap gap-1.5 sm:max-[85rem]:grid sm:max-[85rem]:grid-cols-2 sm:max-[85rem]:gap-1', more)}>
          <LampSwitch pressed={phraseDescend} onClick={() => setFormState({ phraseDescend: !phraseDescend })} title="Come back down after going up">
            Descend
          </LampSwitch>
          <LampSwitch pressed={phraseLoop} onClick={() => setFormState({ phraseLoop: !phraseLoop })} title="Repeat until stopped">
            Loop
          </LampSwitch>
          <LampSwitch pressed={swing} onClick={() => setFormState({ swing: !swing })} title="Swing the eighth notes">
            Swing
          </LampSwitch>
          <LampSwitch pressed={countIn} onClick={() => setFormState({ countIn: !countIn })} title="Four clicks before the phrase starts">
            Count in
          </LampSwitch>
        </div>

        <div className={cx('flex items-center gap-2', more)}>
          <Knob
            id="tempo"
            min={TEMPO.MIN}
            max={TEMPO.MAX}
            step={TEMPO.STEP}
            value={bpm}
            onChange={(v) => setFormState({ bpm: v })}
            logarithmic
            aria-valuetext={`${bpm} beats per minute`}
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-1 pl-1">
              <label htmlFor="tempo" className="text-xs font-medium text-ink-3">Tempo</label>
              <Picker
                variant="inline"
                prefix="Click"
                value={String(clickEvery)}
                onValueChange={(v) => setFormState({ clickEvery: Number(v) as NotesPerClick })}
                groups={CLICK_GROUPS}
                aria-label="Metronome click"
                title={clickEvery ? `Metronome: ${clicksPerMinute(bpm, clickEvery, swing)} clicks a minute` : 'Metronome'}
              />
            </div>
            <TempoStepper bpm={bpm} />
          </div>
        </div>

        <div className={cx('ml-auto flex items-end gap-x-5 gap-y-3 max-sm:w-full sm:max-[72rem]:gap-x-3', more)}>
          <Control label="Sound" className="w-36 max-sm:grow sm:max-[72rem]:w-28 min-[85rem]:w-48">
            <Picker
              value={soundType}
              onValueChange={(v) => setFormState({ soundType: v as SoundType })}
              groups={SOUND_GROUPS}
              aria-label="Sound"
            />
          </Control>

          <div className="flex items-center gap-2">
            <Knob
              id="volume"
              min={0}
              max={100}
              value={volume}
              off={muted}
              onChange={(v) => setFormState({ volume: v, muted: false })}
              aria-valuetext={muted ? 'muted' : `${volume}%`}
            />
            <div className="flex flex-col items-start">
              <label htmlFor="volume" className="text-xs font-medium text-ink-3">{muted ? 'Muted' : 'Volume'}</label>
              <button
                type="button"
                onClick={() => setFormState({ muted: !muted })}
                className="-ml-2 grid h-10 w-9 shrink-0 place-items-center rounded-md text-ink-2 transition-colors hover:bg-surface hover:text-ink"
                aria-label={muted ? 'Unmute' : 'Mute'}
                aria-pressed={muted}
              >
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Transport;
