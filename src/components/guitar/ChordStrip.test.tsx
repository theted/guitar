import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import ChordStrip from '@/components/guitar/ChordStrip';
import { usePlayhead } from '@/components/guitar/hooks/useBacking';
import { MAX_BARS } from '@/constants';
import { setFormState, useFormStore } from '@/store';

describe('ChordStrip', () => {
  beforeEach(() => {
    setFormState({ scale: 'major', tone: 'c', selectedChordDegree: null, chordSevenths: false });
  });

  it('renders the seven diatonic chords of C major', () => {
    render(<ChordStrip />);
    const group = screen.getByRole('group', { name: /diatonic chords/i });
    const buttons = group.querySelectorAll('button');
    expect(buttons).toHaveLength(7);
    expect(group.textContent).toContain('Dm');
    expect(group.textContent).toContain('Bdim');
  });

  it('toggles chord selection in the store', () => {
    render(<ChordStrip />);
    const fifth = screen.getByRole('button', { name: /V G/ });
    fireEvent.click(fifth);
    expect(useFormStore.getState().selectedChordDegree).toBe(5);
    fireEvent.click(fifth);
    expect(useFormStore.getState().selectedChordDegree).toBeNull();
  });

  it('names 7th chords, with their notes and intervals, under 7ths', () => {
    render(<ChordStrip />);
    fireEvent.click(screen.getByRole('radio', { name: '7ths' }));
    expect(useFormStore.getState().chordSevenths).toBe(true);
    const group = screen.getByRole('group', { name: /diatonic chords/i });
    expect(Array.from(group.querySelectorAll('button')).map((button) => button.textContent)).toEqual([
      'Imaj7 Cmaj7', 'ii7 Dm7', 'iii7 Em7', 'IVmaj7 Fmaj7', 'V7 G7', 'vi7 Am7', 'viiø7 Bm7♭5',
    ]);
    expect(screen.getByRole('button', { name: /ii7 Dm7/ })).toHaveAttribute('title', 'Dm7: D F A C (R ♭3 5 ♭7)');
  });

  it('sounds a chord as it is picked, not as it is let go', () => {
    const strum = vi.fn();
    render(<ChordStrip onStrumChord={strum} />);
    const fifth = screen.getByRole('button', { name: /V G/ });
    fireEvent.click(fifth);
    expect(strum).toHaveBeenCalledWith(5);
    fireEvent.click(fifth);
    expect(strum).toHaveBeenCalledTimes(1);
  });

  it('renders nothing for non-heptatonic scales', () => {
    setFormState({ scale: 'pentatonic' });
    render(<ChordStrip />);
    expect(screen.queryByRole('group', { name: /diatonic chords/i })).not.toBeInTheDocument();
  });

  it('spells chords with the key signature (F major has Bb)', () => {
    setFormState({ tone: 'f' });
    render(<ChordStrip />);
    const group = screen.getByRole('group', { name: /diatonic chords/i });
    expect(group.textContent).toContain('B♭');
    expect(group.textContent).not.toMatch(/A[#♯]/);
  });
});

describe('ChordStrip while Play plays the backing', () => {
  beforeEach(() => {
    usePlayhead.setState({ bar: 0, beat: null });
    setFormState({ scale: 'pentatonic', tone: 'a', chordSevenths: false, selectedChordDegree: null, backing: true, progression: [1, 6] });
  });
  afterEach(() => setFormState({ backing: false, progression: null }));

  const palette = () => within(screen.getByRole('group', { name: 'Add a bar' }));

  it('writes the chart: each chord picked is its next bar, and sounds', () => {
    const strum = vi.fn();
    render(<ChordStrip onStrumChord={strum} />);
    fireEvent.click(palette().getByRole('button', { name: /VII G/ }));
    expect(useFormStore.getState().progression).toEqual([1, 6, 7]);
    expect(useFormStore.getState().selectedChordDegree).toBeNull();
    expect(strum).toHaveBeenCalledWith(7);
    // The neck shows the bar just written
    expect(usePlayhead.getState().bar).toBe(2);
    expect(palette().getByRole('button', { name: /VII G/ })).toHaveAttribute('aria-current', 'true');
  });

  it('marks the chord being played', () => {
    usePlayhead.setState({ bar: 1, beat: 0 });
    render(<ChordStrip />);
    expect(palette().getByRole('button', { name: /VI F/ })).toHaveAttribute('aria-current', 'true');
    expect(palette().getByRole('button', { name: /i Am/ })).not.toHaveAttribute('aria-current');
  });

  it('stops at a full chart', () => {
    setFormState({ progression: Array(MAX_BARS).fill(1) });
    render(<ChordStrip />);
    expect(palette().getByRole('button', { name: /VII G/ })).toBeDisabled();
  });
});
