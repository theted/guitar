import { aroundPosition, fretWeight, gaugePx, inlayAt, isWound, maxDot, neckColumns, stringGauge, widthShare, zoomedWidth } from './geometry';

describe('neck geometry', () => {
  it('narrows the frets towards the body, halving every 24', () => {
    expect(fretWeight(1)).toBe(1);
    expect(fretWeight(25)).toBeCloseTo(0.5);
    expect(fretWeight(13)).toBeLessThan(fretWeight(12));
  });

  it('has one column for the open strings plus one per fret', () => {
    expect(neckColumns(24).split(' minmax').length).toBe(25);
    expect(neckColumns(1).startsWith('44px ')).toBe(true);
  });

  it('places inlays like a real neck', () => {
    expect([0, 1, 3, 5, 7, 9, 12, 15, 24].map(inlayAt)).toEqual([0, 0, 1, 1, 1, 1, 2, 1, 2]);
  });
});

describe('strings', () => {
  // abs semitones from E4, against the gauges on the packet
  it.each([
    ['high E', 0, 0.01, false],
    ['B', -5, 0.013, false],
    ['G', -9, 0.017, false],
    ['D', -14, 0.026, true],
    ['A', -19, 0.036, true],
    ['low E', -24, 0.046, true],
    ['bass G', -21, 0.045, true],
    ['bass A', -31, 0.085, true],
    ['bass E', -36, 0.105, true],
  ])('%s is about as thick as a real one', (_, abs, inches, wound) => {
    expect(Math.abs(stringGauge(abs) / inches - 1)).toBeLessThan(0.17);
    expect(isWound(abs)).toBe(wound);
  });

  it('stays drawable however far the pitch is moved', () => {
    expect(gaugePx(60)).toBe(1.2);
    expect(gaugePx(-80)).toBe(8);
    expect(gaugePx(-24)).toBeGreaterThan(gaugePx(-19));
  });
});

describe('zooming in', () => {
  it('knows how much of the neck a run of frets takes', () => {
    expect(widthShare(24, 1, 24)).toBe(1);
    expect(widthShare(24, 1, 12)).toBeGreaterThan(0.5);
    expect(widthShare(24, 4, 10) + widthShare(24, 1, 3) + widthShare(24, 11, 24)).toBeCloseTo(1, 6);
    // Nothing to zoom to
    expect(widthShare(12, 14, 18)).toBe(1);
  });

  it('keeps dots apart on the narrowest fret', () => {
    const smallest = (frets: number) => Number(/^clamp\((\d+)px/.exec(maxDot(frets))?.[1]);
    expect(smallest(24)).toBeLessThan(smallest(12));
    expect(smallest(36)).toBeGreaterThan(24);
    // The last fret's share of the width: more frets, less room each
    const share = (frets: number) => Number(/\* ([\d.]+)/.exec(maxDot(frets))?.[1]);
    expect(share(24)).toBeCloseTo(widthShare(24, 24, 24), 4);
    expect(share(24)).toBeLessThan(share(12));
  });
});

describe('zooming in on a position', () => {
  it('keeps a fret to spare on either side, within the neck', () => {
    expect(aroundPosition(5, 9, 24)).toEqual({ from: 4, to: 10 });
    expect(aroundPosition(0, 4, 24)).toEqual({ from: 0, to: 5 });
    expect(aroundPosition(20, 24, 24)).toEqual({ from: 19, to: 24 });
  });

  it('widens the neck until just those frets fill the page', () => {
    const share = (css: string) => Number(/\/ ([\d.]+)/.exec(css)?.[1]);
    expect(share(zoomedWidth(24, { from: 4, to: 10 }))).toBeCloseTo(widthShare(24, 4, 10), 4);
    // The open lane takes its place on the page only when it's in view
    expect(zoomedWidth(24, { from: 0, to: 5 })).toContain('- 92px');
    expect(zoomedWidth(24, { from: 4, to: 10 })).toContain('- 48px');
  });

  it('lets the notes grow with the frets', () => {
    const share = (css: string) => Number(/\* ([\d.]+)/.exec(css)?.[1]);
    expect(share(maxDot(24, { from: 4, to: 10 }))).toBeGreaterThan(share(maxDot(24)) * 3);
  });
});
