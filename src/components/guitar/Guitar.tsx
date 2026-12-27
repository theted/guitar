import React from "react";
import { useShallow } from "zustand/react/shallow";
import ChordStrip from "./ChordStrip";
import PositionStrip from "./PositionStrip";
import LabelPicker from "./LabelPicker";
import GuitarNeck from "./GuitarNeck";
import FretMarkers from "./FretMarkers";
import { neckMinWidth } from "./geometry";
import { useRenderedStrings } from "@/components/guitar/hooks/useRenderedStrings";
import { useFretboard } from "@/components/guitar/hooks/useFretboard";
import { useScalePositions } from "@/components/guitar/hooks/useScalePositions";
import { useFormStore } from "@/store";
import { WIDE, useMediaQuery } from "@/hooks/useMediaQuery";
import type { PlayNoteFn } from "@/hooks/usePlayback";
import type { PhraseEvent } from "@/components/guitar/hooks/usePhraseEvents";

type Props = {
  onPlayNote?: PlayNoteFn;
  /** The phrase Play runs, for fading the notes it won't play */
  events?: PhraseEvent[];
  /** Sound a chord when it's picked (see usePlayback) */
  onStrumChord?: (degree: number) => void;
};

// How the scale is shown on the neck, and the neck itself.
const Guitar: React.FC<Props> = ({ onPlayNote, onStrumChord, events }) => {
  const { lowAtBottom, leftHanded } = useFormStore(useShallow((state) => ({
    lowAtBottom: state.lowAtBottom,
    leftHanded: state.leftHanded,
  })));
  const { baseNotes, frets } = useFretboard();

  const { descriptors } = useRenderedStrings({ baseNotes, lowAtBottom });

  const wide = useMediaQuery(WIDE);

  // Picking a position brings it into view when the neck is scrolled sideways
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const { activePosition } = useScalePositions();
  const lowFret = activePosition?.lowFret;
  React.useEffect(() => {
    const scroller = scrollRef.current;
    if (lowFret == null || !scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const fret = scroller.querySelector<HTMLElement>(`[data-fret="${lowFret}"]`);
    if (!fret) return;
    // Measured on screen so it works whichever way the neck faces
    const box = scroller.getBoundingClientRect();
    const target = fret.getBoundingClientRect();
    const left = leftHanded ? target.right - box.right + 48 : target.left - box.left - 48;
    scroller.scrollBy({ left, behavior: "smooth" });
  }, [lowFret, leftHanded]);

  return (
    <section className="flex flex-col gap-4" aria-label="Fretboard">
      {/* Frets keep a minimum width; the neck scrolls sideways when they don't fit */}
      <div ref={scrollRef} dir={leftHanded ? "rtl" : undefined} className="neck-scroll -mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
        <div style={{ minWidth: neckMinWidth(frets) }}>
          <GuitarNeck descriptors={descriptors} frets={frets} onPlayNote={onPlayNote} events={events} />
          <FretMarkers frets={frets} />
        </div>
      </div>

      {/* What to practise on it. A wide page names the notes beside the legend instead (Header) */}
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        <PositionStrip />
        <ChordStrip onStrumChord={onStrumChord} />
        {!wide && <LabelPicker />}
      </div>
    </section>
  );
};

export default Guitar;
