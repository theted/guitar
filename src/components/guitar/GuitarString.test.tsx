import React from 'react';
import { render, screen } from '@testing-library/react';
import GuitarString from '@/components/guitar/GuitarString';
import { scales } from '@/constants';
import { selectChord } from '@/components/guitar/hooks/useSelectedChord';

// Every fret is titled with its full name and interval, e.g. "B♭4 (P4)"
const fret = (name: string) => screen.getByTitle(new RegExp(`^${name} `));

describe('GuitarString highlighting', () => {
  const baseProps = {
    stringIndex: 0,
    note: 0, // E4
    frets: 2,
    scales,
    scale: 'blues' as keyof typeof scales,
    keyy: 'e',
  };

  it('gives every fret a tone overlay for playback flashes', () => {
    render(<GuitarString {...baseProps} />);
    expect(fret('E4').querySelector('.tone-overlay')).toBeInTheDocument();
    expect(fret('F♯4').querySelector('.tone-overlay')).toBeInTheDocument();
  });

  it('marks the tonic, the other scale tones and the rest differently', () => {
    render(<GuitarString {...baseProps} note={-2} frets={3} />);
    // D (m7) · D# (off) · E (root) · F (off)
    expect(fret('D4')).toHaveAttribute('data-state', 'scale');
    expect(fret('D♯4')).toHaveAttribute('data-state', 'off');
    expect(fret('E4')).toHaveAttribute('data-state', 'root');
    expect(fret('F4')).toHaveAttribute('data-state', 'off');
  });

  it('shows nothing but notes-to-find when the scale is hidden', () => {
    render(<GuitarString {...baseProps} highlightEnabled={false} />);
    expect(fret('E4')).toHaveAttribute('data-state', 'off');
  });

  it('writes labels left to right on a mirrored neck, so B♭ never reads ♭B', () => {
    render(<div dir="rtl"><GuitarString {...baseProps} keyy="bb" scale="minor" /></div>);
    expect(screen.getByText('G♭').closest('[dir]')).toHaveAttribute('dir', 'ltr');
  });

  it('labels scale tones by note, degree or interval', () => {
    const { rerender } = render(<GuitarString {...baseProps} note={3} frets={0} />); // G4, the m3 of E
    expect(fret('G4').textContent).toBe('G');
    rerender(<GuitarString {...baseProps} note={3} frets={0} labelMode="degree" />);
    expect(fret('G4').textContent).toBe('♭3');
    rerender(<GuitarString {...baseProps} note={3} frets={0} labelMode="interval" />);
    expect(fret('G4').textContent).toBe('m3');
  });

  it('labels from the chord root in chord mode, falling back to degrees', () => {
    // E major's ii7 is F♯m7; G♯ is its 9th, and the scale's 3rd
    const props = { ...baseProps, scale: 'major' as const, note: 4, frets: 0, labelMode: 'chord' as const };
    const { rerender } = render(<GuitarString {...props} chord={selectChord('e', 'major', 2, true)} />);
    expect(fret('G♯4').textContent).toBe('9');
    rerender(<GuitarString {...props} />);
    expect(fret('G♯4').textContent).toBe('3');
  });

  it('highlights a selected chord and steps the rest of the scale back', () => {
    // E major, IV chord = A C# E; open A string: A (root) A# (off) B (scale)
    render(<GuitarString {...baseProps} scale="major" note={5} frets={2} chord={selectChord('e', 'major', 4, false)} />);
    expect(fret('A4')).toHaveAttribute('data-state', 'chord-root');
    expect(fret('A♯4')).toHaveAttribute('data-state', 'off');
    expect(fret('B4')).toHaveAttribute('data-state', 'muted');
  });

  it('says which notes are the root, 3rd, 5th and 7th, so each can have its colour', () => {
    // The A major scale up the A string, then with its IIIm chord (C♯ E G♯) selected
    const roles = (name: string) => fret(name).getAttribute('data-role');
    const props = { ...baseProps, scale: 'major' as const, keyy: 'a', note: 5, frets: 12 };
    const { rerender } = render(<GuitarString {...props} />);
    expect(['A4', 'B4', 'C♯5', 'D5', 'E5', 'F♯5', 'G♯5'].map(roles)).toEqual(['1', null, '3', null, '5', null, '7']);
    expect(roles('A♯4')).toBeNull();
    rerender(<GuitarString {...props} chord={selectChord('a', 'major', 3, false)} />);
    expect(['C♯5', 'E5', 'G♯5'].map(roles)).toEqual(['1', '3', '5']);
  });

  it('says which finger frets each note of the position', () => {
    // A minor pentatonic at the 5th fret of the high E: A and C
    render(
      <GuitarString {...baseProps} scale="pentatonic" keyy="a" frets={12} labelMode="finger" positionFrets={new Set([5, 8])} positionLowFret={5} />
    );
    expect(fret('A4').textContent).toBe('1');
    expect(fret('C5').textContent).toBe('4');
    expect(fret('D5').textContent).toBe('');
  });

  it('draws the string at the gauge its pitch calls for', () => {
    const line = (note: number) => {
      const { container, unmount } = render(<GuitarString {...baseProps} note={note} />);
      const row = container.querySelector<HTMLElement>('.neck-string')!;
      const drawn = { gauge: parseFloat(row.style.getPropertyValue('--gauge')), wound: row.hasAttribute('data-wound') };
      unmount();
      return drawn;
    };
    const [lowE, d, highE] = [line(-24), line(-14), line(0)];
    expect(lowE.gauge).toBeGreaterThan(d.gauge);
    expect(d.gauge).toBeGreaterThan(highE.gauge);
    expect([lowE.wound, d.wound, highE.wound]).toEqual([true, true, false]);
  });

  it('says which way through the phrase a fret is played, when fading', () => {
    render(<GuitarString {...baseProps} playedFrets={new Map([[1, 'down' as const]])} />);
    expect(fret('E4')).toHaveAttribute('data-played', 'none');
    expect(fret('F4')).toHaveAttribute('data-played', 'down');
  });

  it('flags frets outside the practised position', () => {
    render(<GuitarString {...baseProps} positionFrets={new Set([1, 2])} />);
    expect(fret('E4')).toHaveAttribute('data-outside');
    expect(fret('F♯4')).not.toHaveAttribute('data-outside');
  });
});

describe('GuitarString enharmonic spelling', () => {
  it('spells the fourth of F major as B♭, not A♯', () => {
    // Open A string (A4 = abs 5), fret 1 sounds Bb4
    render(
      <GuitarString
        stringIndex={0}
        note={5}
        frets={1}
        scales={scales}
        scale="major"
        keyy="f"
      />
    );
    expect(fret('B♭4')).toHaveTextContent('B♭');
    expect(screen.queryByTitle(/^A♯4/)).not.toBeInTheDocument();
  });

  it('spells non-scale chromatic notes plainly in sharp keys', () => {
    // Fret 1 on the open E string sounds F natural — outside E major, spelled F
    render(
      <GuitarString
        stringIndex={0}
        note={0}
        frets={1}
        scales={scales}
        scale="major"
        keyy="e"
      />
    );
    expect(fret('F4')).toHaveTextContent('F');
  });
});
