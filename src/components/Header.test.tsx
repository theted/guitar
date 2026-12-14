import { render, screen, fireEvent } from '@testing-library/react';
import Header from '@/components/Header';
import { setFormState, useFormStore } from '@/store';

const renderHeader = () => render(<Header onOpenSettings={() => {}} />);

describe('Header', () => {
  beforeEach(() => {
    setFormState({ scale: 'major', tone: 'e' });
  });

  it('lists all twelve keys chromatically from C, with real accidentals', () => {
    renderHeader();
    const keys = screen.getByRole('radiogroup', { name: 'Key' });
    expect(Array.from(keys.querySelectorAll('button')).map((b) => b.textContent)).toEqual([
      'C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B',
    ]);
  });

  it('changes key in one click', () => {
    renderHeader();
    fireEvent.click(screen.getByRole('radio', { name: 'B♭' }));
    expect(useFormStore.getState().tone).toBe('bb');
    expect(screen.getByRole('radio', { name: 'B♭' })).toHaveAttribute('aria-checked', 'true');
  });

  it('opens help from its button', () => {
    const onOpenHelp = vi.fn();
    render(<Header onOpenSettings={() => {}} onOpenHelp={onOpenHelp} />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });

  it.each([['m', 'marimba'], ['a', 'marimba-ambient']])('recalls the four-octave Snake exercise with %s', (key, soundType) => {
    setFormState({ tone: 'c', selectedPosition: 1, selectedChordDegree: 2, muted: true, volume: 25, leftHanded: true });
    renderHeader();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Presets' }), { key });
    expect(useFormStore.getState()).toMatchObject({
      tone: 'e', scale: 'blues', phraseMode: 'snake', phraseOctaves: 4, bpm: 700, soundType,
      selectedPosition: null, selectedChordDegree: null, muted: true, volume: 25, leftHanded: true,
    });
  });

  it('loads the bells exercise and resets unrelated practice selections', () => {
    setFormState({ tuningName: 'Bass Standard', strings: 4, startOctave: 2, selectedPosition: 2, selectedChordDegree: 1, swing: true, phraseLoop: true, muted: true });
    renderHeader();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Presets' }), { key: 'b' });
    expect(useFormStore.getState()).toMatchObject({
      tone: 'g', scale: 'major', phraseMode: 'sevenths', phraseOctaves: 2, bpm: 180,
      soundType: 'bells', reverb: 'high', tuningName: 'Standard', strings: 6, startOctave: 4,
      selectedPosition: null, selectedChordDegree: null, swing: false, phraseLoop: false, muted: true,
    });
  });

  it('sets the bass tuning and concert register for the picked bass exercise', () => {
    setFormState({ tuningName: 'Standard', strings: 6, startOctave: 4, reverb: 'high', swing: true });
    renderHeader();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Presets' }), { key: 'p' });
    expect(useFormStore.getState()).toMatchObject({
      tone: 'e', scale: 'pentatonic', phraseMode: 'pedal-tone', phraseOctaves: 2, bpm: 240,
      soundType: 'bass-picked', tuningName: 'Bass Standard', strings: 4, startOctave: 2,
      reverb: 'normal', swing: false,
    });
  });

  it('titles the page with the key and scale', () => {
    renderHeader();
    const title = screen.getByRole('heading', { level: 1 });
    expect(title.textContent).toContain('E');
    expect(screen.getByRole('combobox', { name: 'Scale' })).toHaveTextContent('Major');
  });
});

describe('Header title', () => {
  it('names the scale the way it is written (D♭ minor reads as C♯ minor)', () => {
    setFormState({ tone: 'db', scale: 'minor' });
    render(<Header onOpenSettings={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('C♯');
    // The key row still shows the key that was picked
    expect(screen.getByRole('radio', { name: 'D♭' })).toHaveAttribute('aria-checked', 'true');
  });
});
