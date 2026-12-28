import { render, screen, fireEvent, within } from '@testing-library/react';
import Transport from '@/components/Transport';
import { usePlayhead } from '@/components/guitar/hooks/useBacking';
import { setFormState, useFormStore } from '@/store';

const renderTransport = () => render(<Transport isPlaying={false} onTogglePlay={() => {}} />);

describe('Transport octaves', () => {
  it('marks octaves that do not fit on the neck, and shows what will play', () => {
    setFormState({ selectedPosition: null, phraseOctaves: 5 });
    render(<Transport isPlaying={false} onTogglePlay={() => {}} maxOctaves={3} />);
    const group = screen.getByRole('radiogroup', { name: 'Octaves' });
    const options = Array.from(group.querySelectorAll('button'));
    expect(options.map((b) => b.disabled)).toEqual([false, false, false, true, true]);
    expect(options[2]).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Transport while practising a position', () => {
  beforeEach(() => {
    setFormState({ scale: 'pentatonic', tone: 'a', tuningName: 'Standard', strings: 6, frets: 24, startOctave: 4, positionSpan: 5, selectedPosition: null, selectedChordDegree: null });
  });

  it('offers patterns and octaves when no position is selected', () => {
    renderTransport();
    expect(screen.getByRole('combobox', { name: 'Pattern' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Octaves' })).toBeInTheDocument();
  });

  it('hides them for a position, and says which one is playing', () => {
    setFormState({ selectedPosition: 2 });
    renderTransport();
    expect(screen.queryByRole('combobox', { name: 'Pattern' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Octaves' })).not.toBeInTheDocument();
    expect(screen.getByText('Position 2')).toBeInTheDocument();
    expect(screen.getByText(/frets \d+–\d+/)).toBeInTheDocument();
    // Descend and loop still shape how the box is played
    expect(screen.getByRole('button', { name: 'Descend' })).toBeInTheDocument();
  });

  it('goes back to patterns in one click', () => {
    setFormState({ selectedPosition: 2 });
    renderTransport();
    fireEvent.click(screen.getByRole('button', { name: /play patterns/i }));
    expect(useFormStore.getState().selectedPosition).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Pattern' })).toBeInTheDocument();
  });
});

describe('Transport while practising a chord', () => {
  beforeEach(() => {
    setFormState({
      scale: 'major', tone: 'c', tuningName: 'Standard', strings: 6, frets: 24, startOctave: 4,
      positionSpan: 5, selectedPosition: null, selectedChordDegree: 2, chordSevenths: true, arpShape: 'straight',
    });
  });

  it('swaps the pattern for the chord and how to arpeggiate it', () => {
    renderTransport();
    expect(screen.queryByRole('combobox', { name: 'Pattern' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Arpeggio shape' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Octaves' })).toBeInTheDocument();
    expect(screen.getByText('ii7')).toBeInTheDocument();
    expect(screen.getByText('Dm7')).toBeInTheDocument();
  });

  it('plays the chord as it lies in a selected position', () => {
    setFormState({ selectedPosition: 2 });
    renderTransport();
    expect(screen.queryByRole('combobox', { name: 'Arpeggio shape' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Octaves' })).not.toBeInTheDocument();
    expect(screen.getByText('Dm7')).toBeInTheDocument();
    expect(screen.getByText('Position 2')).toBeInTheDocument();
    // Letting go of the chord keeps the position
    fireEvent.click(screen.getByRole('button', { name: /whole position/i }));
    expect(useFormStore.getState().selectedChordDegree).toBeNull();
    expect(useFormStore.getState().selectedPosition).toBe(2);
  });

  it('goes back to patterns in one click', () => {
    renderTransport();
    fireEvent.click(screen.getByRole('button', { name: /play patterns/i }));
    expect(useFormStore.getState().selectedChordDegree).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Pattern' })).toBeInTheDocument();
  });
});

describe('Transport in stand view', () => {
  it('shows play and the tempo, and the rest when asked', () => {
    setFormState({ selectedPosition: null, selectedChordDegree: null });
    render(<Transport isPlaying={false} onTogglePlay={() => {}} compact />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Faster' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('combobox', { name: 'Pattern' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More playback controls' }));
    expect(screen.getByRole('combobox', { name: 'Pattern' })).toBeInTheDocument();
  });
});

describe('Transport metronome', () => {
  it('has a click, a count-in, and shows the count in place of Pause', () => {
    setFormState({ clickEvery: 4, countIn: false, bpm: 300, swing: false });
    const { rerender } = render(<Transport isPlaying={false} onTogglePlay={() => {}} />);
    const click = screen.getByRole('combobox', { name: 'Metronome click' });
    expect(click).toHaveTextContent('Click every 4 notes');
    expect(click).toHaveAttribute('title', 'Metronome: 75 clicks a minute');

    fireEvent.click(screen.getByRole('button', { name: 'Count in' }));
    expect(useFormStore.getState().countIn).toBe(true);

    rerender(<Transport isPlaying onTogglePlay={() => {}} count={3} />);
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveTextContent('3');
    setFormState({ clickEvery: 0, countIn: false });
  });
});

describe('Transport with the backing', () => {
  beforeEach(() => {
    usePlayhead.setState({ bar: 0, beat: null });
    setFormState({
      scale: 'major', tone: 'c', selectedPosition: null, selectedChordDegree: null, chordSevenths: false,
      backing: false, progression: null, bpm: 300, backingBpm: 90,
    });
  });
  afterEach(() => setFormState({ backing: false, progression: null }));

  it('swaps the pattern for a progression with one switch, and back', () => {
    renderTransport();
    const group = screen.getByRole('radiogroup', { name: 'Play' });
    expect(within(group).getByRole('radio', { name: 'Phrase' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(group).getByRole('radio', { name: 'Backing' }));
    expect(useFormStore.getState().backing).toBe(true);
    expect(screen.queryByRole('combobox', { name: 'Pattern' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Octaves' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Loop' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Progression' })).toHaveTextContent('Four chords');
    // The arrows move the choice, and the focus with it
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Backing' }), { key: 'ArrowLeft' });
    expect(useFormStore.getState().backing).toBe(false);
    expect(screen.getByRole('radio', { name: 'Phrase' })).toHaveFocus();
  });

  it('says why a scale has no backing', () => {
    setFormState({ scale: 'chromatic' });
    renderTransport();
    expect(screen.getByRole('radio', { name: 'Backing' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Backing' })).toHaveAttribute('title', expect.stringMatching(/no chords/));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Phrase' }), { key: 'ArrowRight' });
    expect(useFormStore.getState().backing).toBe(false);
  });

  it('takes a blues in seventh chords, as it is known', () => {
    setFormState({ scale: 'blues', tone: 'a' });
    renderTransport();
    fireEvent.click(screen.getByRole('radio', { name: 'Backing' }));
    expect(useFormStore.getState().chordSevenths).toBe(true);
    expect(screen.getByRole('combobox', { name: 'Progression' })).toHaveTextContent('12-bar blues');
    expect(screen.getByRole('combobox', { name: 'Bar 5, D7' })).toBeInTheDocument();
  });

  it('keeps a tempo of its own', () => {
    setFormState({ backing: true });
    renderTransport();
    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    expect(useFormStore.getState()).toMatchObject({ bpm: 300, backingBpm: 95 });
  });

  it('can only play a chart with something in it', () => {
    setFormState({ backing: true, progression: [] });
    renderTransport();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByText(/an empty chart/i)).toBeInTheDocument();
  });
});
