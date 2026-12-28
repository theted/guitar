import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import BackingChart from '@/components/BackingChart';
import { useBacking, usePlayhead } from '@/components/guitar/hooks/useBacking';
import { useShownChord } from '@/components/guitar/hooks/useSelectedChord';
import { setFormState, useFormStore } from '@/store';

const strum = vi.fn();
const Chart: React.FC = () => {
  const backing = useBacking();
  return (
    <>
      {backing && <BackingChart backing={backing} onStrumChord={strum} />}
      <output>{useShownChord()?.name ?? 'none'}</output>
    </>
  );
};

const bars = () => screen.getAllByRole('combobox');
const chart = () => useFormStore.getState().progression;
const shown = () => screen.getByRole('status').textContent;

describe('BackingChart', () => {
  beforeEach(() => {
    strum.mockClear();
    usePlayhead.setState({ bar: 0, beat: null });
    setFormState({ scale: 'major', tone: 'c', chordSevenths: false, backing: true, progression: [1, 1, 4, 5], selectedChordDegree: null });
  });
  afterEach(() => setFormState({ backing: false, progression: null }));

  it('is a bar for each chord, named for whoever cannot see it', () => {
    render(<Chart />);
    expect(screen.getByRole('group', { name: 'Chart, 4 bars, repeated' })).toBeInTheDocument();
    expect(bars().map((bar) => bar.getAttribute('aria-label'))).toEqual(['Bar 1, C', 'Bar 2, C', 'Bar 3, F', 'Bar 4, G']);
    // The second bar is drawn as a repeat, without its name
    expect(bars()[1]).not.toHaveTextContent('C');
    expect(bars()[1].querySelector('svg')).toBeInTheDocument();
  });

  it('lights the beats of the bar being played, and the neck has its chord', () => {
    render(<Chart />);
    expect(shown()).toBe('C');
    act(() => usePlayhead.setState({ bar: 2, beat: 1 }));
    expect(bars().map((bar) => bar.querySelectorAll('[data-lit]').length)).toEqual([0, 0, 2, 0]);
    expect(shown()).toBe('F');
  });

  it('changes the chord in a bar, and sounds it', () => {
    render(<Chart />);
    fireEvent.keyDown(bars()[2], { key: 'ArrowDown' });
    // Looking at a bar puts its chord on the neck
    expect(shown()).toBe('F');
    fireEvent.keyDown(screen.getByRole('option', { name: /Am/ }), { key: 'Enter' });
    expect(chart()).toEqual([1, 1, 6, 5]);
    expect(strum).toHaveBeenCalledWith(6);
    expect(shown()).toBe('Am');
  });

  it('removes a bar from its menu', () => {
    render(<Chart />);
    fireEvent.keyDown(bars()[3], { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Remove this bar' }), { key: 'Enter' });
    expect(chart()).toEqual([1, 1, 4]);
    expect(strum).not.toHaveBeenCalled();
    // It was the one on the neck: the last one left takes over
    expect(shown()).toBe('F');
  });

  it('is one tab stop, walked with the arrows, and Delete takes a bar out', async () => {
    render(<Chart />);
    expect(bars().map((bar) => bar.tabIndex)).toEqual([0, -1, -1, -1]);
    act(() => bars()[0].focus());
    fireEvent.keyDown(bars()[0], { key: 'ArrowRight' });
    await waitFor(() => expect(bars()[1]).toHaveFocus());
    fireEvent.keyDown(bars()[1], { key: 'ArrowRight' });
    await waitFor(() => expect(bars()[2]).toHaveFocus());
    fireEvent.keyDown(bars()[2], { key: 'Delete' });
    expect(chart()).toEqual([1, 1, 5]);
    await waitFor(() => expect(bars()[2]).toHaveFocus());
  });

  it('empties, and says how to fill it', () => {
    render(<Chart />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(chart()).toEqual([]);
    expect(screen.getByText(/tap the chords under the neck/i)).toBeInTheDocument();
    // With no chord to show, the neck has the whole scale
    expect(shown()).toBe('none');
  });
});
