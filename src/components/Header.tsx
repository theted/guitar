import React from 'react';
import { Check, CircleHelp, Link2, SlidersHorizontal } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Picker } from '@/components/ui/select';
import ScaleLegend from '@/components/guitar/ScaleLegend';
import LabelPicker from '@/components/guitar/LabelPicker';
import KeyStrip from '@/components/KeyStrip';
import { SCALE_GROUP_OPTIONS, keyLabel } from '@/components/controls/options';
import { setFormState, useFormStore } from '@/store';
import { WIDE, useMediaQuery } from '@/hooks/useMediaQuery';
import { scales, type ScaleName } from '@/constants';
import { getDiatonicChords } from '@/theory/chords';
import { getScalePitchClasses } from '@/music';
import { getDisplayTonic, formatNote } from '@/theory/spelling';
import { pretty } from '@/lib/notation';

type HeaderProps = {
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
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

  // The address bar always describes the current exercise (useShareableUrl)
  const [copied, setCopied] = React.useState(false);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable: the address bar still has the link */ }
  };

  const wide = useMediaQuery(WIDE);

  const utility = 'inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink';

  return (
    <header className="flex flex-col gap-4 pt-3">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <span className="type-wide text-sm font-semibold tracking-tight text-ink">
          Guitar Scale Finder
        </span>
        {/* Beside the name when there's room, under it when there isn't */}
        <KeyStrip className="max-[1199px]:order-last" />
        <div className="ml-auto flex items-center gap-1">
          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              className={utility}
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
            className={utility}
            aria-label={copied ? 'Link copied' : 'Copy a link to this exercise'}
            title="Copy a link to this key, scale, pattern and tempo"
          >
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
            <span className="hidden sm:inline" aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className={utility}
            aria-label="Instrument and display settings"
          >
            <span className="hidden sm:inline">
              {tuningName} tuning, {strings} strings
            </span>
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* The scale's name, then its notes: one thing, read left to right. The
          notes are drawn as on the neck, so they are its colour key too. */}
      <div className="flex flex-wrap items-center gap-x-10 gap-y-3">
        <h1 className="type-title flex min-w-0 items-baseline gap-[0.28em] text-[clamp(2.1rem,4.6vw,3.6rem)]">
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
        {wide && <LabelPicker className="ml-auto" />}
      </div>
    </header>
  );
};

export default Header;
