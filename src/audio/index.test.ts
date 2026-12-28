import { playSemitoneAt } from '@/audio';
import { semitoneToFrequency, synthesizeSound } from './synthesis';

vi.mock('./context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./context')>()),
  getAudioContext: () => ({}),
}));
vi.mock('./synthesis', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./synthesis')>()),
  synthesizeSound: vi.fn(),
}));

describe('playSemitoneAt', () => {
  beforeEach(() => vi.mocked(synthesizeSound).mockClear());

  /** What each voice was kept under, its frequency, and how it was to sound */
  const voices = () => vi.mocked(synthesizeSound).mock.calls.map(([, key, frequency, , , , , options]) => ({ key, frequency, options }));

  it('keeps a note on the neck under its pitch, at the level of the sound', () => {
    playSemitoneAt(5, 0, { type: 'piano' });
    expect(voices()).toEqual([{ key: 5, frequency: 440, options: { level: 1, damped: false } }]);
  });

  it("keeps the backing's under its string, so neither cuts the other", () => {
    playSemitoneAt(5, 0, { type: 'acoustic-steel', backingString: 3, level: 0.25 });
    playSemitoneAt(7, 0, { type: 'acoustic-steel', backingString: 3, level: 0.25 });
    playSemitoneAt(7, 0, { type: 'acoustic-steel', backingString: 4, level: 0.25 });
    const [first, second, other] = voices();
    expect(first).toEqual({ key: first.key, frequency: 440, options: { level: 0.25, damped: true } });
    expect(second.frequency).toBe(semitoneToFrequency(7));
    expect(second.key).toBe(first.key);
    expect(other.key).not.toBe(first.key);
    // Below anything there's a string, or a click, for
    expect(Math.max(first.key, other.key)).toBeLessThan(-19_999);
  });

  it("turns a backing down in sounds that don't die away", () => {
    playSemitoneAt(5, 0, { type: 'organ', backingString: 0, level: 0.5 });
    const { level } = voices()[0].options as { level: number };
    expect(level).toBeLessThan(0.5);
    expect(level).toBeGreaterThan(0.2);
  });
});
