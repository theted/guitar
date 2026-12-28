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

  it('turns the backing off for a scale with no chords to play it over', () => {
    setFormState({ scale: 'major', backing: true, selectedChordDegree: 2 });
    renderHeader();
    const pick = (name: string) => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Scale' }), { key: 'ArrowDown' });
      fireEvent.keyDown(screen.getByRole('option', { name }), { key: 'Enter' });
    };
    // A five-note scale has a backing, but no chords of its own to practise
    pick('Pentatonic minor');
    expect(useFormStore.getState()).toMatchObject({ scale: 'pentatonic', backing: true, selectedChordDegree: null });
    pick('Whole tone');
    expect(useFormStore.getState()).toMatchObject({ scale: 'whole tone', backing: false });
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

describe('Header in stand view', () => {
  it('is one row: the name, its notes and the way back', () => {
    const onToggleStand = vi.fn();
    render(<Header onOpenSettings={() => {}} stand onToggleStand={onToggleStand} />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Notes in the scale' })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Key' })).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Stand view' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(onToggleStand).toHaveBeenCalledTimes(1);
  });

  it('has no way back on a screen too short for anything else', () => {
    render(<Header onOpenSettings={() => {}} stand />);
    expect(screen.queryByRole('button', { name: 'Stand view' })).not.toBeInTheDocument();
  });
});
