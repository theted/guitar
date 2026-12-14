import React, { useMemo } from 'react';
import cx from 'classnames';
import { useShallow } from 'zustand/react/shallow';
import { getScalePitchClasses, keyToOffset } from '@/music';
import { getSpellingMap, formatNoteWithOctave } from '@/theory/spelling';
import { relativeTo } from '@/theory/pitch';
import { scales } from '@/constants';
import { toneAnimationManager } from '@/lib/tone-animation';
import { pretty } from '@/lib/notation';
import { useFormStore } from '@/store';
import type { PhraseEvent } from './hooks/usePhraseEvents';

type StepProps = {
  index: number;
  label: string;
  isTonic: boolean;
  /** Pitch within this phrase, from lowest (0) to highest (1) */
  height: number;
};

// Memoized on primitives: rebuilding the event list (a BPM change, say) leaves
// every step untouched, so the registry entries survive.
const PhraseStep: React.FC<StepProps> = React.memo(({ index, label, isTonic, height }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    toneAnimationManager.registerStep(element, index);
    return () => { toneAnimationManager.clearStep(element); };
  }, [index]);

  return (
    <div
      ref={ref}
      className="tabular relative isolate flex max-w-12 shrink-0 grow select-none flex-col items-center gap-0.5 rounded-md px-1.5 py-1 text-xs font-medium"
    >
      <span className="relative h-5 w-full" aria-hidden>
        <span
          className={cx('absolute inset-x-0 h-1 rounded-full', isTonic ? 'bg-tonic' : 'bg-ink-3')}
          style={{ bottom: `${height * 80}%` }}
        />
      </span>
      <span className={isTonic ? 'text-ink' : 'text-ink-2'}>{label}</span>
      <span className="tone-overlay" />
      <span className="tone-cue" />
    </div>
  );
});

type Props = {
  events: PhraseEvent[];
};

/**
 * The phrase as it will be played, note by note. Each step lights up on its
 * beat and the strip scrolls to follow, so a long run stays readable.
 */
const PhraseStrip: React.FC<Props> = ({ events }) => {
  const { scale, keyy } = useFormStore(
    useShallow((state) => ({ scale: state.scale, keyy: state.tone }))
  );
  const viewportRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    toneAnimationManager.setStepViewport(viewportRef.current);
    return () => { toneAnimationManager.setStepViewport(null); };
  }, []);

  const keyOffset = useMemo(() => keyToOffset(keyy), [keyy]);
  const spellingMap = useMemo(
    () => getSpellingMap(keyy, getScalePitchClasses(scales[scale])),
    [keyy, scale]
  );

  // Rebuilt whenever the event list is, but the steps below are memoized on
  // primitives — a tempo change re-runs this and touches no DOM.
  const steps = useMemo(() => {
    const pitches = events.map(({ abs }) => abs);
    const low = Math.min(...pitches);
    const high = Math.max(...pitches);
    return pitches.map((abs) => ({
      label: pretty(formatNoteWithOctave(abs, spellingMap)),
      isTonic: relativeTo(abs, keyOffset) === 0,
      height: high === low ? 0.5 : (abs - low) / (high - low),
    }));
  }, [events, spellingMap, keyOffset]);

  if (steps.length === 0) return null;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="tabular w-16 shrink-0 text-xs font-medium text-ink-3">
        {steps.length} notes
      </span>
      <div
        ref={viewportRef}
        className="phrase-strip flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [mask-image:linear-gradient(90deg,transparent,#000_1.5rem,#000_calc(100%-1.5rem),transparent)] px-6"
        role="group"
        aria-label={`Phrase — ${steps.length} notes`}
      >
        {steps.map((step, index) => (
          <PhraseStep
            key={index}
            index={index}
            label={step.label}
            isTonic={step.isTonic}
            height={step.height}
          />
        ))}
      </div>
    </div>
  );
};

export default PhraseStrip;
