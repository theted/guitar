import React from "react";
import { Segmented } from "@/components/ui/segmented";
import { useScalePositions } from "@/components/guitar/hooks/useScalePositions";
import { useSelectedChord } from "@/components/guitar/hooks/useSelectedChord";
import { cn } from "@/lib/utils";
import { setFormState, useFormStore, type LabelMode } from "@/store";

type LabelOption = { value: LabelMode; label: string; title: string };

const LABEL_OPTIONS: readonly LabelOption[] = [
  { value: "note", label: "Notes", title: "Name each note (E, F♯, G…)" },
  { value: "degree", label: "Degrees", title: "Show each note's scale degree (1, ♭3, 5…)" },
  { value: "interval", label: "Intervals", title: "Show each note's interval from the root (P1, m3, P5…)" },
];

const CHORD_LABEL_OPTION: LabelOption = {
  value: "chord",
  label: "Chord",
  title: "Name each note from the chord's root: its tones R, 3, 5, 7 and the rest of the scale as 9, 11, 13",
};

const FINGER_LABEL_OPTION: LabelOption = {
  value: "finger",
  label: "Fingers",
  title: "Which finger frets each note in this position: 1 is the index, 4 the little finger, 0 an open string",
};

// What the dots on the neck say
const LabelPicker: React.FC<{ className?: string }> = ({ className }) => {
  const labelMode = useFormStore((state) => state.labelMode);
  // Chord labels only mean something while a chord is selected, and fingers
  // while the hand is in a position; without one a stored "chord" reads as
  // degrees and "finger" as notes (see dotText and GuitarNeck)
  const chord = useSelectedChord();
  const { activePosition } = useScalePositions();
  const options = [
    ...LABEL_OPTIONS,
    ...(chord ? [CHORD_LABEL_OPTION] : []),
    ...(activePosition ? [FINGER_LABEL_OPTION] : []),
  ];
  const shown =
    !chord && labelMode === "chord" ? "degree"
    : !activePosition && labelMode === "finger" ? "note"
    : labelMode;

  return (
    <div className={cn("flex min-w-0 max-w-full items-center gap-3", className)}>
      <span className="shrink-0 text-xs font-medium text-ink-3">Labels</span>
      <Segmented
        aria-label="Label notes with"
        size="sm"
        value={shown}
        onChange={(value) => setFormState({ labelMode: value })}
        options={options}
        className="quiet-scroll overflow-x-auto"
      />
    </div>
  );
};

export default LabelPicker;
