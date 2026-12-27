import { render } from '@testing-library/react';
import GuitarNeck from '@/components/guitar/GuitarNeck';
import { useRenderedStrings } from '@/components/guitar/hooks/useRenderedStrings';
import { setFormState } from '@/store';
import type { PhraseEvent } from '@/components/guitar/hooks/usePhraseEvents';
import { renderHook } from '@testing-library/react';

// Standard tuning, low string first
const STANDARD = [-24, -19, -14, -9, -5, 0];

const markedRows = (lowAtBottom: boolean) => {
  setFormState({ scale: 'major', tone: 'e', singleStringScale: true, highlightEnabled: true, selectedChordDegree: null, selectedPosition: null });
  const { result } = renderHook(() => useRenderedStrings({ baseNotes: STANDARD, lowAtBottom }));
  const { container } = render(<GuitarNeck descriptors={result.current.descriptors} frets={2} />);
  return Array.from(container.querySelectorAll('.neck-string')).map(
    (row) => row.querySelectorAll('.fret:not([data-state="off"])').length > 0
  );
};

describe('GuitarNeck "lowest string only"', () => {
  it('marks the low E whether it is drawn at the bottom or the top', () => {
    // Rows are listed top to bottom as drawn
    expect(markedRows(true)).toEqual([false, false, false, false, false, true]);
    expect(markedRows(false)).toEqual([true, false, false, false, false, false]);
  });
});

describe('GuitarNeck fading what the phrase won\'t play', () => {
  // E F# G# on the low E string: frets 0, 2 and 4, back down from 4 to 2
  const events: PhraseEvent[] = [
    [-24, 0], [-22, 2], [-20, 4], [-22, 2],
  ].map(([abs, fret], index) => ({ abs, index, startTimeSec: index * 0.2, durSec: 0.2, stringIndex: 0, fret }));

  const playedOnLowE = (fadeUnplayed: boolean) => {
    setFormState({
      scale: 'major', tone: 'e', singleStringScale: false, highlightEnabled: true, selectedChordDegree: null,
      selectedPosition: null, tuningName: 'Standard', strings: 6, startOctave: 4, fadeUnplayed, flashMode: 'fret',
    });
    const { result } = renderHook(() => useRenderedStrings({ baseNotes: STANDARD, lowAtBottom: true }));
    const { container } = render(<GuitarNeck descriptors={result.current.descriptors} frets={5} events={events} />);
    // The low E is drawn last (at the bottom)
    const rows = container.querySelectorAll('.neck-string');
    return Array.from(rows[rows.length - 1].querySelectorAll('.fret')).map((fret) => fret.getAttribute('data-played'));
  };

  it('marks each fret by which way the phrase plays it', () => {
    expect(playedOnLowE(true)).toEqual(['up', 'none', 'both', 'none', 'both', 'none']);
  });

  it('marks nothing with the setting off', () => {
    expect(playedOnLowE(false)).toEqual([null, null, null, null, null, null]);
  });
});

describe('GuitarNeck finger labels', () => {
  const labels = (selectedPosition: number | null) => {
    setFormState({
      scale: 'pentatonic', tone: 'a', singleStringScale: false, highlightEnabled: true, selectedChordDegree: null,
      selectedPosition, tuningName: 'Standard', strings: 6, startOctave: 4, labelMode: 'finger', fadeUnplayed: false,
    });
    const { result } = renderHook(() => useRenderedStrings({ baseNotes: STANDARD, lowAtBottom: true }));
    const { container, unmount } = render(<GuitarNeck descriptors={result.current.descriptors} frets={12} />);
    const neck = container.querySelector('.neck')!;
    const text = Array.from(neck.querySelectorAll('.fret:not([data-state="off"]):not([data-outside]) .fret-label')).map((label) => label.textContent);
    const mode = neck.getAttribute('data-labels');
    unmount();
    return { mode, text: new Set(text) };
  };

  it('number the fingers in a position, and give way to note names without one', () => {
    const inPosition = labels(1);
    expect(inPosition.mode).toBe('finger');
    expect([...inPosition.text].every((finger) => /^[0-4]$/.test(finger ?? ''))).toBe(true);
    const open = labels(null);
    expect(open.mode).toBe('note');
    expect(open.text).toEqual(new Set(['A', 'C', 'D', 'E', 'G']));
  });
});
