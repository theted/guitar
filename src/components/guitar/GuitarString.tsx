import React, { useCallback } from "react";
import { SoundType, ensureAudioInitialized } from "@/audio";
import { scheduler } from "@/scheduler";
import { scales as baseScales, type ScaleName } from "@/constants";
import { toneAnimationManager } from "@/lib/tone-animation";
import { pretty } from "@/lib/notation";
import { intervalName } from "@/theory/intervals";
import { gaugePx, isWound } from "./geometry";
import type { FretLocation } from "@/theory/fingering";
import type { LabelMode } from "@/store";
import { useStringNotes, type FretDescriptor } from "./hooks/useStringNotes";
import type { SelectedChord } from "./hooks/useSelectedChord";
import type { PlayedOn } from "./phraseCoverage";
import type { PlayNoteFn } from "@/hooks/usePlayback";

type ScaleDefinition = typeof baseScales;

type UseFretClickArgs = {
  soundType: SoundType;
  onPlayNote?: PlayNoteFn;
};

const useFretClick = ({ soundType, onPlayNote }: UseFretClickArgs) => {
  return useCallback(
    async (note: number, at: FretLocation) => {
      try {
        await ensureAudioInitialized();
        scheduler.triggerNow(note, 300, soundType, (abs, durMs) => onPlayNote?.(abs, durMs, undefined, at));
      } catch (error) {
        console.error('Failed to play note:', error);
      }
    },
    [soundType, onPlayNote]
  );
};

type FretState = "root" | "scale" | "chord" | "chord-root" | "muted" | "off";

// How a fret is drawn. A selected chord takes over the colouring; the rest of
// the scale stays as small markers so the chord can be seen inside it.
const fretState = (d: FretDescriptor): FretState => {
  if (d.chordTone !== null) {
    if (d.chordTone) return d.isChordRoot ? "chord-root" : "chord";
    return d.showScaleHighlight ? "muted" : "off";
  }
  if (!d.showScaleHighlight) return "off";
  return d.isBase ? "root" : "scale";
};

const withoutOctave = (label: string) => label.replace(/-?\d+$/, "");

const dotText = (d: FretDescriptor, state: FretState, labelMode: LabelMode): string => {
  if (state === "off" || labelMode === "note") return pretty(withoutOctave(d.label));
  // Without a selected chord, chord labels fall back to the scale's degrees
  if (labelMode === "chord") return d.chordLabel ?? d.degreeName ?? "";
  if (labelMode === "degree") return d.degreeName ?? "";
  if (labelMode === "finger") return d.finger === null ? "" : String(d.finger);
  return intervalName(d.relativePc);
};

// What a screen reader hears for a fret: the note, what it is in the scale
// (if the neck is showing that), and where it is
const cellLabel = (d: FretDescriptor, state: FretState): string => {
  const role =
    state === "root" ? "root"
    : state === "scale" || state === "muted" ? d.degreeName
    : state === "chord-root" ? "chord root"
    : state === "chord" ? "chord tone"
    : null;
  const where = d.fret === 0 ? "open string" : `fret ${d.fret}`;
  return [pretty(d.label), role, where].filter(Boolean).join(", ");
};

type StringFretProps = {
  descriptor: FretDescriptor;
  /** Low-based string index (0 = lowest string), for positional flashes */
  stringIndex: number;
  onClick: (note: number, at: FretLocation) => void;
  labelMode: LabelMode;
  /** The neck's one tab stop (roving tabindex, see GuitarNeck) */
  tabStop: boolean;
};

// Memoized: ~150 instances render per fretboard; descriptor identity is stable
// (useStringNotes memo) so unrelated store changes skip all of them.
const StringFret: React.FC<StringFretProps> = React.memo(({ descriptor, stringIndex, onClick, labelMode, tabStop }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    toneAnimationManager.applyToneClass(element, descriptor.actualNote, {
      fret: { stringIndex, fret: descriptor.fret },
    });
    return () => { toneAnimationManager.clearToneClass(element); };
  }, [descriptor.actualNote, descriptor.fret, stringIndex]);

  const state = fretState(descriptor);

  return (
    <div
      ref={ref}
      data-abs={descriptor.actualNote}
      data-state={state}
      data-role={state === "off" ? undefined : descriptor.role ?? undefined}
      data-outside={descriptor.inPosition === false ? "" : undefined}
      data-played={descriptor.played ?? undefined}
      data-string={stringIndex}
      data-fret={descriptor.fret}
      role="gridcell"
      tabIndex={tabStop ? 0 : -1}
      aria-label={cellLabel(descriptor, state)}
      title={`${pretty(descriptor.label)} (${intervalName(descriptor.relativePc)})`}
      className={descriptor.fret === 0 ? "fret fret-open" : "fret"}
      onClick={() => onClick(descriptor.actualNote, { stringIndex, fret: descriptor.fret })}
    >
      <span className="fret-dot" />
      {/* Tone-based animation overlay — primary highlighting system */}
      <span className="tone-overlay" />
      {/* The ring that marks this fret as the next note */}
      <span className="tone-cue" />
      {/* On top, so it can be read while the note is lit. Left to right by
          itself: the left-handed neck isn't, which would write B♭ as ♭B */}
      <span className="fret-label" dir="ltr">{dotText(descriptor, state, labelMode)}</span>
    </div>
  );
});

type Props = {
  /** Low-based string index (0 = lowest string) */
  stringIndex: number;
  note: number;
  frets: number;
  /** Grid columns shared with the board, see geometry.ts */
  columns?: string;
  scales?: ScaleDefinition;
  scale: ScaleName;
  keyy: string;
  highlightEnabled?: boolean;
  lowestStringOnly?: boolean;
  /** The lowest-pitched string, for "lowest string only" */
  isLowest?: boolean;
  labelMode?: LabelMode;
  soundType?: SoundType;
  /** The chord being practised, or null */
  chord?: SelectedChord | null;
  /** Frets of the active practice position on this string, null when off */
  positionFrets?: Set<number> | null;
  /** The frets that position covers */
  positionLowFret?: number;
  positionHighFret?: number;
  /** Frets the phrase plays on this string and which way, null when not fading */
  playedFrets?: ReadonlyMap<number, PlayedOn> | null;
  /** The fret on this string that holds the neck's tab stop, if any */
  tabStopFret?: number | null;
  onPlayNote?: PlayNoteFn;
}

const GuitarString: React.FC<Props> = React.memo(({
  stringIndex,
  note,
  frets,
  columns,
  scales = baseScales,
  scale,
  keyy,
  highlightEnabled = true,
  lowestStringOnly = false,
  isLowest = false,
  labelMode = "note",
  soundType = "marimba",
  chord = null,
  positionFrets = null,
  positionLowFret,
  positionHighFret,
  playedFrets = null,
  tabStopFret = null,
  onPlayNote,
}) => {
  const fretDescriptors = useStringNotes({
    note,
    frets,
    scale,
    keyy,
    scaleMap: scales,
    highlightEnabled,
    lowestStringOnly,
    isLowest,
    chord,
    positionFrets,
    positionLowFret,
    positionHighFret,
    playedFrets,
  });

  const handleFretClick = useFretClick({ soundType, onPlayNote });

  const gridTemplateColumns = columns ?? `repeat(${frets + 1}, minmax(44px, 1fr))`;
  const style = { gridTemplateColumns, "--gauge": `${gaugePx(note)}px` } as React.CSSProperties;

  // Playback sets the string moving through the animation registry, like the frets
  const waveRef = React.useRef<HTMLSpanElement | null>(null);
  React.useEffect(() => {
    toneAnimationManager.registerString(stringIndex, waveRef.current);
    return () => { toneAnimationManager.registerString(stringIndex, null); };
  }, [stringIndex]);

  return (
    <div
      className="neck-string"
      style={style}
      data-wound={isWound(note) ? "" : undefined}
      role="row"
      aria-label={`${pretty(fretDescriptors[0]?.label ?? "")} string`}
    >
      <span className="string-line" aria-hidden />
      <span className="string-motion" style={{ gridTemplateColumns }} aria-hidden>
        <span ref={waveRef} className="string-wave" />
      </span>
      {fretDescriptors.map((descriptor) => (
        <StringFret
          key={descriptor.fret}
          descriptor={descriptor}
          stringIndex={stringIndex}
          onClick={handleFretClick}
          labelMode={labelMode}
          tabStop={tabStopFret === descriptor.fret}
        />
      ))}
    </div>
  );
});

export default GuitarString;
