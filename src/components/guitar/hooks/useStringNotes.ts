import { useMemo } from "react";
import { getScalePitchClasses, keyToOffset } from "@/music";
import { relativeTo } from "@/theory/pitch";
import { getSpellingMap, formatNoteWithOctave, getDegreeNames } from "@/theory/spelling";
import { noteRoles, type NoteRole } from "@/theory/roles";
import { fingersOnString, type Finger } from "@/theory/fingering";
import type { SelectedChord } from "./useSelectedChord";
import type { PlayedOn } from "../phraseCoverage";
import { scales } from "@/constants";
import type { ScaleName } from "@/constants";
import type { PitchClass } from "@/types/music";

type ScaleMap = typeof scales;

type UseStringNotesArgs = {
  note: number;
  frets: number;
  scale: ScaleName;
  keyy: string;
  scaleMap?: ScaleMap;
  /** Master switch for marking scale notes at all */
  highlightEnabled: boolean;
  /** Mark the scale on the lowest string only */
  lowestStringOnly: boolean;
  /** This is the lowest-pitched string (whichever row it's drawn in) */
  isLowest: boolean;
  /** The chord being practised (see useSelectedChord), or null */
  chord?: SelectedChord | null;
  /** Frets of the active practice position on this string, null when off */
  positionFrets?: Set<number> | null;
  /** The frets that position covers: the index finger sits at the first */
  positionLowFret?: number;
  positionHighFret?: number;
  /** Frets the phrase plays on this string and which way, null when not fading */
  playedFrets?: ReadonlyMap<number, PlayedOn> | null;
};

// A chord's note outside the scale, by its distance from the tonic
const DEGREE_OF_PC = ["1", "♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7"] as const;

type FretDescriptor = {
  fret: number;
  actualNote: number;
  label: string;
  /** Pitch class relative to the key tonic */
  relativePc: number;
  isSelected: boolean;
  isBase: boolean;
  showScaleHighlight: boolean;
  degree: number | null;
  /** How the scale reads this note: "1", "♭3", "♯4"… null outside the scale and the chord */
  degreeName: string | null;
  /** null when no chord is selected; otherwise membership in the chord */
  chordTone: boolean | null;
  isChordRoot: boolean;
  /** The note named from the chord's root (R, ♭3, 9 …); null with no chord or outside the scale */
  chordLabel: string | null;
  /** Which coloured note this is (root, 3rd, 5th, 7th), counted from the chord's
   * root while one is selected; null for the rest of the scale and outside it */
  role: NoteRole | null;
  /** null when no position is selected; otherwise membership in the box */
  inPosition: boolean | null;
  /** The finger that frets this note in the selected position; null outside it */
  finger: Finger | null;
  /** Which way through the phrase this fret is played, "none" if never; null when not fading */
  played: PlayedOn | "none" | null;
};

export const useStringNotes = ({
  note,
  frets,
  scale,
  keyy,
  scaleMap = scales,
  highlightEnabled,
  lowestStringOnly,
  isLowest,
  chord = null,
  positionFrets = null,
  positionLowFret = 0,
  positionHighFret = positionLowFret,
  playedFrets = null,
}: UseStringNotesArgs): FretDescriptor[] => {
  return useMemo(() => {
    const descriptors: FretDescriptor[] = [];
    const pitchClasses = getScalePitchClasses(scaleMap[scale]);
    const keyOffset = keyToOffset(keyy);
    const spellingMap = getSpellingMap(keyy, pitchClasses);
    const names = getDegreeNames(keyy, pitchClasses);

    // Named from the chord's root while one is selected, so its own root, 3rd,
    // 5th and 7th carry the colours
    const scaleRoles = noteRoles(names);
    const roles = chord?.roles ?? new Map<number, NoteRole | null>(pitchClasses.map((pc, index) => [pc, scaleRoles[index]]));

    const chordPcs = chord ? new Set<number>(chord.tones) : null;
    // A blues' dominant chords, or the chords under a pentatonic, have notes
    // the scale doesn't: written as the chord writes them
    chord?.spelling.forEach((note) => {
      if (!pitchClasses.includes(relativeTo(note.pc, keyOffset))) spellingMap[note.pc] = note;
    });

    // In reach of the hand: the box's own notes, and any of the chord's between them
    const inBox = (fret: number, relativePc: PitchClass): boolean =>
      positionFrets !== null &&
      (positionFrets.has(fret) ||
        (!pitchClasses.includes(relativePc) && fret >= positionLowFret && fret <= positionHighFret));
    const boxFrets = Array.from({ length: frets + 1 }, (_, fret) => fret).filter((fret) => {
      const relativePc = relativeTo(note + fret, keyOffset);
      return positionFrets?.has(fret) || (chordPcs?.has(relativePc) && inBox(fret, relativePc));
    });
    const boxFingers = fingersOnString(boxFrets, positionLowFret);
    const fingers = new Map(boxFrets.map((fret, index) => [fret, boxFingers[index]]));

    for (let fret = 0; fret <= frets; fret += 1) {
      const actualNote = note + fret;
      const relativePc = relativeTo(actualNote, keyOffset);
      const isSelected = pitchClasses.includes(relativePc);
      const isBase = relativePc === 0;
      const showScaleHighlight =
        highlightEnabled && isSelected && (!lowestStringOnly || isLowest);
      const degree = isSelected ? pitchClasses.indexOf(relativePc) + 1 : null;
      const chordTone = chordPcs ? chordPcs.has(relativePc) : null;
      const degreeName = degree != null ? names[degree - 1] : chordTone ? DEGREE_OF_PC[relativePc] : null;
      const label = formatNoteWithOctave(actualNote, spellingMap);
      const isChordRoot = chord != null && relativePc === chord.root;
      const chordLabel = chord?.labels.get(relativePc) ?? null;
      const role = degree != null || chordTone ? roles.get(relativePc) ?? null : null;
      const finger = fingers.get(fret) ?? null;
      const inPosition = positionFrets ? inBox(fret, relativePc) : null;
      const played = playedFrets ? playedFrets.get(fret) ?? "none" : null;

      descriptors.push({
        fret,
        actualNote,
        label,
        relativePc,
        isSelected,
        isBase,
        showScaleHighlight,
        degree,
        degreeName,
        chordTone,
        isChordRoot,
        chordLabel,
        role,
        inPosition,
        finger,
        played,
      });
    }

    return descriptors;
  }, [note, frets, scale, keyy, scaleMap, highlightEnabled, lowestStringOnly, isLowest, chord, positionFrets, positionLowFret, positionHighFret, playedFrets]);
};

export type { FretDescriptor };
