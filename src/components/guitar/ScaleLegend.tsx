import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { keyToOffset, getScalePitchClasses } from '@/music';
import { getScaleSpelling, getDegreeNames, formatNote } from '@/theory/spelling';
import { intervalName } from '@/theory/intervals';
import { noteRoles } from '@/theory/roles';
import { pretty } from '@/lib/notation';
import { scales } from '@/constants';
import { useFormStore } from '@/store';
import ScaleDegree from './ScaleDegree';
import { useShownChord } from './hooks/useSelectedChord';

// The scale's notes with their degrees, drawn as they are on the neck: this is
// what its colours mean. Each lights up as it sounds. While a chord is being
// practised they are named, and coloured, from the chord's root.
const ScaleLegend: React.FC = () => {
  const { scale, keyy, noteColors } = useFormStore(
    useShallow((state) => ({
      scale: state.scale,
      keyy: state.tone,
      noteColors: state.noteColors,
    }))
  );

  const chord = useShownChord();
  const keyOffset = useMemo(() => keyToOffset(keyy), [keyy]);
  const pitchClasses = useMemo(() => getScalePitchClasses(scales[scale]), [scale]);
  const degrees = useMemo(
    () => (chord ? pitchClasses.map((pc) => chord.labels.get(pc) ?? '') : getDegreeNames(keyy, pitchClasses)),
    [chord, keyy, pitchClasses]
  );
  const roles = useMemo(
    () => (chord ? pitchClasses.map((pc) => chord.roles.get(pc) ?? null) : noteRoles(degrees)),
    [chord, pitchClasses, degrees]
  );
  const degreeLabels = useMemo(
    () => getScaleSpelling(keyy, pitchClasses).map((note) => pretty(formatNote(note))),
    [keyy, pitchClasses]
  );

  return (
    <ol className="legend flex flex-wrap gap-x-1.5 gap-y-2" aria-label="Notes in the scale" data-colors={noteColors}>
      {pitchClasses.map((pc, index) => (
        <ScaleDegree
          key={pc}
          label={degreeLabels[index]}
          degree={degrees[index]}
          interval={intervalName(pc)}
          abs={keyOffset + pc}
          role={roles[index]}
          inChord={chord ? chord.tones.includes(pc) : undefined}
        />
      ))}
    </ol>
  );
};

export default ScaleLegend;
