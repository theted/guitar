import React from "react";
import { useShallow } from "zustand/react/shallow";
import ChordStrip from "./ChordStrip";
import PositionStrip from "./PositionStrip";
import LabelPicker from "./LabelPicker";
import GuitarNeck from "./GuitarNeck";
import FretMarkers from "./FretMarkers";
import { aroundPosition, neckMinWidth, zoomedWidth } from "./geometry";
import KeyStrip from "@/components/KeyStrip";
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
  /** Stand view: zoom in on the position, and bring the keys down here */
  stand?: boolean;
  /** The number being counted in, shown over the neck, or null */
  count?: number | null;
};

const scrollBehavior = (): ScrollBehavior => (useFormStore.getState().reduceAnimations ? "auto" : "smooth");

// How the scale is shown on the neck, and the neck itself.
const Guitar: React.FC<Props> = ({ onPlayNote, onStrumChord, events, stand = false, count = null }) => {
  const { lowAtBottom, leftHanded } = useFormStore(useShallow((state) => ({
    lowAtBottom: state.lowAtBottom,
    leftHanded: state.leftHanded,
  })));
  const { baseNotes, frets } = useFretboard();

  const { descriptors } = useRenderedStrings({ baseNotes, lowAtBottom });

  const wide = useMediaQuery(WIDE);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  // On a phone the positions and chords are picked from below the neck, which
  // may have scrolled away: bring it back to show what was picked
  const selectedChordDegree = useFormStore((state) => state.selectedChordDegree);
  const selectedPosition = useFormStore((state) => state.selectedPosition);
  React.useEffect(() => {
    if (selectedChordDegree == null && selectedPosition == null) return;
    scrollRef.current?.scrollIntoView?.({ block: "nearest", behavior: scrollBehavior() });
  }, [selectedChordDegree, selectedPosition]);

  // Picking a position brings it into view when the neck is scrolled sideways
  const { activePosition } = useScalePositions();
  const lowFret = activePosition?.lowFret;
  // Read from across the room, only the frets being played matter
  const highFret = activePosition?.highFret;
  const zoom = React.useMemo(
    () => (stand && lowFret != null && highFret != null ? aroundPosition(lowFret, highFret, frets) : null),
    [stand, lowFret, highFret, frets]
  );
  const firstShown = zoom ? zoom.from : lowFret;
  const leadIn = zoom ? 24 : 48;
  React.useEffect(() => {
    const scroller = scrollRef.current;
    if (firstShown == null || !scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const fret = scroller.querySelector<HTMLElement>(`[data-fret="${firstShown}"]`);
    if (!fret) return;
    // Measured on screen so it works whichever way the neck faces
    const box = scroller.getBoundingClientRect();
    const target = fret.getBoundingClientRect();
    const left = leftHanded ? target.right - box.right + leadIn : target.left - box.left - leadIn;
    scroller.scrollBy({ left, behavior: scrollBehavior() });
  }, [firstShown, leadIn, leftHanded]);

  return (
    <section className={stand ? "flex flex-col gap-2.5" : "flex flex-col gap-4"} aria-label="Fretboard">
      <div className="relative">
        {/* Frets keep a minimum width; the neck scrolls sideways when they don't fit */}
        <div ref={scrollRef} dir={leftHanded ? "rtl" : undefined} className="neck-scroll -mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          <div style={{ minWidth: neckMinWidth(frets), width: zoom ? zoomedWidth(frets, zoom) : undefined }}>
            <GuitarNeck descriptors={descriptors} frets={frets} onPlayNote={onPlayNote} events={events} zoom={zoom} />
            <FretMarkers frets={frets} />
          </div>
        </div>
        {/* Read from where the guitar is, so it's as large as the neck allows */}
        {count != null && <span key={count} className="count-in" aria-hidden>{count}</span>}
      </div>

      {/* What to practise on it. A wide page names the notes beside the legend instead (Header) */}
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        <PositionStrip />
        {/* On a tablet the labels go beside the positions: 7ths don't leave them room next to the chords */}
        <ChordStrip onStrumChord={onStrumChord} className={stand || wide ? undefined : "sm:order-last"} />
        {(stand || !wide) && <LabelPicker />}
        {stand && <KeyStrip />}
      </div>
    </section>
  );
};

export default Guitar;
