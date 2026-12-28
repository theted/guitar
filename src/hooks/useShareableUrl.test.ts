import { renderHook } from '@testing-library/react';
import { readUrlHash, toUrlHash, useShareableUrl } from './useShareableUrl';
import { setFormState, useFormStore } from '@/store';

describe('shareable URL', () => {
  it('round-trips the exercise through the hash', () => {
    const state = { tone: 'bb', scale: 'pentatonic major', phraseMode: 'thirds', bpm: 140 } as const;
    expect(readUrlHash(toUrlHash(state))).toEqual(state);
  });

  it('ignores anything it does not recognise', () => {
    expect(readUrlHash('#key=h&scale=nope&pattern=jazz&bpm=fast')).toEqual({});
    expect(readUrlHash('#bpm=5000').bpm).toBe(1300);
    expect(readUrlHash('')).toEqual({});
  });

  it('only takes scales from the catalog, not names every object has', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(readUrlHash(`#key=a&scale=${name}`)).toEqual({ tone: 'a' });
    }
  });

  it('opens a shared link, then keeps the address bar in step', () => {
    vi.useFakeTimers();
    try {
      setFormState({ tone: 'e', scale: 'blues' });
      window.history.replaceState(null, '', '#key=a&scale=dorian');
      renderHook(() => useShareableUrl());
      expect(useFormStore.getState().tone).toBe('a');
      expect(useFormStore.getState().scale).toBe('dorian');

      setFormState({ tone: 'g' });
      vi.advanceTimersByTime(400);
      expect(window.location.hash).toContain('key=g');
      expect(window.location.hash).toContain('scale=dorian');
    } finally {
      vi.useRealTimers();
    }
  });

  it('batches rapid changes into one address-bar write', () => {
    vi.useFakeTimers();
    const replace = vi.spyOn(window.history, 'replaceState');
    try {
      renderHook(() => useShareableUrl());
      replace.mockClear();
      for (let bpm = 100; bpm < 200; bpm += 5) setFormState({ bpm });
      vi.advanceTimersByTime(400);
      expect(replace).toHaveBeenCalledTimes(1);
      expect(window.location.hash).toContain('bpm=195');
    } finally {
      replace.mockRestore();
      vi.useRealTimers();
    }
  });

  it('plays a linked pattern rather than a stored position or chord', () => {
    setFormState({ selectedPosition: 3, selectedChordDegree: 2 });
    window.history.replaceState(null, '', '#key=c&scale=major&pattern=thirds');
    renderHook(() => useShareableUrl());
    expect(useFormStore.getState().selectedPosition).toBeNull();
    expect(useFormStore.getState().selectedChordDegree).toBeNull();
    expect(useFormStore.getState().phraseMode).toBe('thirds');
  });

  it('follows a link pasted into the address bar without a reload', () => {
    renderHook(() => useShareableUrl());
    window.location.hash = '#key=d&scale=lydian';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(useFormStore.getState().tone).toBe('d');
    expect(useFormStore.getState().scale).toBe('lydian');
  });

  it('takes no tempo from an empty one', () => {
    expect(readUrlHash('#key=a&bpm=')).toEqual({ tone: 'a' });
  });
});

describe('a link to a backing', () => {
  const backing = {
    tone: 'a', scale: 'minor', phraseMode: 'thirds', bpm: 300, backing: true, progression: [1, 4, 7, 3],
    backingFeel: 'picked', chordSevenths: true, swing: true, backingBpm: 75,
  } as const;
  const state = { ...backing, progression: [...backing.progression] };

  it('has the chart and how it is played, in place of a pattern', () => {
    expect(toUrlHash(state)).toBe('#key=a&scale=minor&chart=1-4-7-3&feel=picked&chords=sevenths&swing=on&bpm=75');
    const { phraseMode: _, bpm: __, ...shared } = state;
    expect(readUrlHash(toUrlHash(state))).toEqual(shared);
  });

  it('is a link to the phrase when the backing is off, or has no chords to play', () => {
    expect(toUrlHash({ ...state, backing: false })).toBe('#key=a&scale=minor&pattern=thirds&bpm=300');
    expect(toUrlHash({ ...state, scale: 'chromatic' })).toBe('#key=a&scale=chromatic&pattern=thirds&bpm=300');
  });

  it('shares the chart a scale starts with, and still knows it as that', () => {
    const hash = toUrlHash({ ...state, scale: 'blues', progression: null });
    expect(hash).toContain('chart=1-1-1-1-4-4-1-1-5-4-1-5');
    expect(readUrlHash(hash).progression).toBeNull();
  });

  it('keeps an empty chart empty', () => {
    const hash = toUrlHash({ ...state, progression: [] });
    expect(readUrlHash(hash)).toMatchObject({ backing: true, progression: [], backingBpm: 75 });
    // The tempo is the backing's: the phrase keeps its own
    expect(readUrlHash(hash)).not.toHaveProperty('bpm');
  });

  it('only takes degrees there are, and names from the catalogs', () => {
    for (const chart of ['0-1', '1-8', '1--2', '1-x', '-1', '1.5', Array(17).fill(1).join('-')]) {
      expect(readUrlHash(`#key=a&scale=minor&chart=${chart}`)).toMatchObject({ backing: true, progression: null });
    }
    for (const name of ['constructor', '__proto__', 'toString', 'loud']) {
      expect(readUrlHash(`#key=a&chart=1-4&feel=${name}&chords=${name}&swing=${name}`))
        .toEqual({ tone: 'a', backing: true, progression: [1, 4] });
    }
    expect(readUrlHash('#chart=1-4&bpm=9999').backingBpm).toBe(240);
  });

  it('opens on the backing, and a link to a pattern turns it off again', () => {
    setFormState({ backing: false, selectedPosition: 2, selectedChordDegree: 5 });
    window.history.replaceState(null, '', toUrlHash(state));
    const { unmount } = renderHook(() => useShareableUrl());
    expect(useFormStore.getState()).toMatchObject({
      backing: true, progression: [1, 4, 7, 3], backingFeel: 'picked', backingBpm: 75,
      selectedPosition: null, selectedChordDegree: null,
    });
    window.location.hash = '#key=c&scale=major&pattern=thirds';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(useFormStore.getState()).toMatchObject({ backing: false, phraseMode: 'thirds' });
    unmount();
  });
});
