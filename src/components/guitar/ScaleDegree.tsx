import React from "react";
import { toneAnimationManager } from "@/lib/tone-animation";
import type { NoteRole } from "@/theory/roles";

type ScaleDegreeProps = {
  label: string;
  /** What the note is, as the neck would say it: "♭3", or "R" of a chord */
  degree: string;
  /** Interval name relative to the tonic, e.g. "m3", for the tooltip */
  interval?: string;
  abs: number;
  /** Which of the coloured notes this is, or null for the rest of the scale */
  role: NoteRole | null;
  /** Whether the note is in the selected chord (hollow if not, as on the neck); undefined with none */
  inChord?: boolean;
};

const ScaleDegree: React.FC<ScaleDegreeProps> = React.memo(({
  label,
  degree,
  interval,
  abs,
  role,
  inChord,
}) => {
  const ref = React.useRef<HTMLSpanElement | null>(null);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // The legend shows degrees, not pitches — it lights up for its tone in
    // whichever octave the phrase happens to be playing.
    toneAnimationManager.applyToneClass(element, abs, { anyOctave: true });
    return () => { toneAnimationManager.clearToneClass(element); };
  }, [abs]);

  return (
    <li
      className="flex min-w-10 flex-col items-center gap-1.5"
      title={interval ? `${label}: ${degree} (${interval})` : undefined}
    >
      <span
        ref={ref}
        data-role={role ?? undefined}
        data-state={inChord ? "chord" : undefined}
        className={inChord === false ? "note legend-note legend-note-outside" : "note legend-note"}
      >
        <span className="tone-overlay" />
        <span className="relative">{label}</span>
      </span>
      <span className="text-xs font-semibold leading-none text-ink-2">{degree}</span>
    </li>
  );
});

export default ScaleDegree;
