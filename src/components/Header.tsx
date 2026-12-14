import React from 'react';
import { AudioLines, Check, CircleHelp, Link2, SlidersHorizontal } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Picker } from '@/components/ui/select';
import ScaleLegend from '@/components/guitar/ScaleLegend';
import { SCALE_GROUP_OPTIONS, KEYS_CHROMATIC, keyLabel } from '@/components/controls/options';
import { setFormState, useFormStore, type FormState } from '@/store';
import { stepKey } from '@/hooks/useKeyboardShortcuts';
import { cn } from '@/lib/utils';
import { DEFAULTS, scales, type ScaleName } from '@/constants';
import { getDiatonicChords } from '@/theory/chords';
import { getScalePitchClasses } from '@/music';
import { getDisplayTonic, formatNote } from '@/theory/spelling';
import { pretty } from '@/lib/notation';

type HeaderProps = {
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
};

type Exercise = {
  value: string;
  label: string;
  settings: Pick<FormState, 'phraseMode' | 'phraseOctaves' | 'bpm' | 'soundType'> &
    Partial<Pick<FormState, 'tone' | 'scale' | 'reverb' | 'swing' | 'tuningName' | 'strings' | 'startOctave'>>;
};

const snake = { phraseMode: 'snake', phraseOctaves: 4, bpm: 700 } as const;
const PRESETS: Array<{ label: string; options: Exercise[] }> = [
  {
    label: 'E Blues · Snake · 4 octaves',
    options: [
      { value: 'marimba', label: 'Marimba · 700 bpm', settings: { ...snake, soundType: 'marimba' } },
      { value: 'ambient', label: 'Ambient marimba · 700 bpm', settings: { ...snake, soundType: 'marimba-ambient' } },
    ],
  },
  {
    label: 'E Blues · Full scale · 2 octaves',
    options: [{
      value: 'steel', label: 'Steel-string · 300 bpm',
      settings: { phraseMode: 'full-scale', phraseOctaves: 2, bpm: 300, soundType: 'acoustic-steel' },
    }],
  },
  {
    label: 'Atmospheres',
    options: [
      {
        value: 'moonlit-mallets', label: 'Ambient marimba · A Hirajoshi · Snake',
        settings: { ...snake, tone: 'a', scale: 'hirajoshi', bpm: 360, phraseOctaves: 2, soundType: 'marimba-ambient', reverb: 'high' },
      },
      {
        value: 'bell-garden', label: 'Bells · G Major · Sevenths',
        settings: { tone: 'g', scale: 'major', phraseMode: 'sevenths', phraseOctaves: 2, bpm: 180, soundType: 'bells', reverb: 'high' },
      },
      {
        value: 'lydian-clouds', label: 'Synth pad · C Lydian · Full scale',
        settings: { tone: 'c', scale: 'lydian', phraseMode: 'full-scale', phraseOctaves: 2, bpm: 90, soundType: 'synth-pad', reverb: 'high' },
      },
      {
        value: 'dorian-breath', label: 'Flute · D Dorian · Thirds',
        settings: { tone: 'd', scale: 'dorian', phraseMode: 'thirds', phraseOctaves: 2, bpm: 200, soundType: 'flute', reverb: 'high' },
      },
    ],
  },
  {
    label: 'Strings & grooves',
    options: [
      {
        value: 'nylon-minor', label: 'Nylon guitar · A Harmonic minor · Full scale',
        settings: { tone: 'a', scale: 'harmonic minor', phraseMode: 'full-scale', phraseOctaves: 2, bpm: 180, soundType: 'acoustic-nylon' },
      },
      {
        value: 'clean-swing', label: 'Clean guitar · E Dorian · Swung thirds',
        settings: { tone: 'e', scale: 'dorian', phraseMode: 'thirds', phraseOctaves: 2, bpm: 240, soundType: 'guitar-clean', swing: true },
      },
      {
        value: 'overdrive', label: 'Overdriven guitar · E Minor · Power chords',
        settings: { tone: 'e', scale: 'minor', phraseMode: 'power-chord', phraseOctaves: 2, bpm: 280, soundType: 'guitar-distorted', reverb: 'low' },
      },
      {
        value: 'picked-bass', label: 'Picked bass · E Pentatonic minor · Pedal tone',
        settings: { tone: 'e', scale: 'pentatonic', phraseMode: 'pedal-tone', phraseOctaves: 2, bpm: 240, soundType: 'bass-picked', tuningName: 'Bass Standard', strings: 4, startOctave: 2 },
      },
    ],
  },
  {
    label: 'Keys & synth',
    options: [
      {
        value: 'piano-triads', label: 'Piano · C Major · Triads',
        settings: { tone: 'c', scale: 'major', phraseMode: 'triads', phraseOctaves: 2, bpm: 240, soundType: 'piano' },
      },
      {
        value: 'organ-swing', label: 'Organ · G Mixolydian · Swung thirds',
        settings: { tone: 'g', scale: 'mixolydian', phraseMode: 'thirds', phraseOctaves: 2, bpm: 210, soundType: 'organ', swing: true },
      },
      {
        value: 'synth-cascade', label: 'Synth lead · A Minor · Snake complex',
        settings: { tone: 'a', scale: 'minor', phraseMode: 'snake-complex', phraseOctaves: 2, bpm: 360, soundType: 'synth-lead' },
      },
    ],
  },
];

// Load the whole exercise together, leaving volume, mute and display preferences alone.
const loadPreset = (value: string) => {
  const preset = PRESETS.flatMap((group) => group.options).find((option) => option.value === value);
  if (!preset) throw new Error(`Unknown exercise preset: ${value}`);
  setFormState({
    tuningName: DEFAULTS.TUNING, strings: DEFAULTS.STRINGS, frets: DEFAULTS.FRETS, startOctave: 4,
    tone: 'e', scale: 'blues', selectedPosition: null, selectedChordDegree: null,
    phraseDescend: true, phraseLoop: false, swing: false, reverb: 'normal',
    ...preset.settings,
  });
};

// A scale without diatonic chords drops the chord selection, rather than
// keeping it hidden and silently reviving it later
const scaleChange = (tone: string, scale: ScaleName) =>
  getDiatonicChords(tone, getScalePitchClasses(scales[scale])).length > 0
    ? { scale }
    : { scale, selectedChordDegree: null };

// Everything about *what* is on the neck: the key, the scale, and the notes
// that make it up. The title is the scale picker itself.
const Header: React.FC<HeaderProps> = ({ onOpenSettings, onOpenHelp }) => {
  const { scale, tone, tuningName, strings } = useFormStore(useShallow((state) => ({
    scale: state.scale,
    tone: state.tone,
    tuningName: state.tuningName,
    strings: state.strings,
  })));


  // The title names the scale the way it's written: D♭ minor reads as C♯ minor
  const titleTonic = React.useMemo(
    () => pretty(formatNote(getDisplayTonic(tone, getScalePitchClasses(scales[scale])))),
    [tone, scale]
  );

  // One tab stop for the twelve keys; arrows move the selection, as in any
  // radio group (the global ←/→ shortcut does the same when nothing's focused)
  const keyRowRef = React.useRef<HTMLDivElement | null>(null);
  const onKeyRowKeyDown = (event: React.KeyboardEvent) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    stepKey(delta);
    requestAnimationFrame(() => {
      keyRowRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    });
  };

  // The address bar always describes the current exercise (useShareableUrl)
  const [copied, setCopied] = React.useState(false);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable: the address bar still has the link */ }
  };

  return (
    <header className="flex flex-col gap-4 pt-3">
      <div className="flex items-center justify-between gap-4">
        <span className="type-wide text-sm font-semibold tracking-tight text-ink">
          Guitar Scale Finder
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Picker
            value=""
            onValueChange={loadPreset}
            groups={PRESETS}
            aria-label="Presets"
            title="Load a sound and exercise"
            placeholder={
              <span className="flex items-center gap-2">
                <AudioLines className="h-4 w-4" aria-hidden />
                <span className="hidden md:inline">Presets</span>
              </span>
            }
            className="h-8 w-auto border-0 bg-transparent px-2.5 text-ink-2 hover:bg-surface hover:text-ink max-md:[&>svg]:hidden"
          />
          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink"
              aria-label="Help"
              title="How it works (?)"
              aria-keyshortcuts="?"
            >
              <CircleHelp className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Help</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink"
            aria-label={copied ? 'Link copied' : 'Copy a link to this exercise'}
            title="Copy a link to this key, scale, pattern and tempo"
          >
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
            <span className="hidden sm:inline" aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink"
            aria-label="Instrument and display settings"
          >
            <span className="hidden md:inline">
              {tuningName} tuning, {strings} strings
            </span>
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div
        ref={keyRowRef}
        role="radiogroup"
        aria-label="Key"
        onKeyDown={onKeyRowKeyDown}
        className="quiet-scroll -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        {KEYS_CHROMATIC.map((key) => {
          const active = key === tone;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => { if (!active) setFormState({ tone: key }); }}
              className={cn(
                'h-9 min-w-10 shrink-0 rounded-lg px-2 text-sm font-semibold transition-colors',
                active
                  ? 'bg-ink text-bg'
                  : 'text-ink-2 ring-1 ring-inset ring-line hover:bg-surface hover:text-ink'
              )}
            >
              {keyLabel(key)}
            </button>
          );
        })}
      </div>

      {/* The scale's name, then its notes: one thing, read left to right */}
      <div className="flex flex-wrap items-end gap-x-12 gap-y-3">
        <h1 className="type-title flex min-w-0 items-baseline gap-[0.28em] text-[clamp(2rem,4.6vw,3.4rem)]">
          <span title={titleTonic !== keyLabel(tone) ? `Written as ${titleTonic}, the usual name for this scale from ${keyLabel(tone)}` : undefined}>
            {titleTonic}
          </span>
          <Picker
            variant="title"
            value={scale}
            onValueChange={(v) => setFormState(scaleChange(tone, v as ScaleName))}
            groups={SCALE_GROUP_OPTIONS}
            aria-label="Scale"
            title="Change scale"
          />
        </h1>
        <ScaleLegend />
      </div>
    </header>
  );
};

export default Header;
