/**
 * Tone-flash animation system.
 *
 * Fret/legend elements register themselves once; flashes look the matching
 * elements up in a registry and animate their overlay via the Web Animations
 * API. No DOM queries, no CSS class toggling, no document-wide style
 * invalidation per note.
 *
 * Modes:
 *  - 'pitch-class' (default): a note flashes every registered element with the
 *    same pitch class, in any octave.
 *  - 'octave-specific': only elements at the exact octave flash. Elements
 *    registered with `anyOctave` opt out — they stand for a pitch class rather
 *    than a sounding pitch, so they flash in both modes.
 *
 * A flash has two parts (see `flashKeyframes`): the note being played is lit
 * at full strength for its step, then drops to a dim trail that fades out. At
 * a fast tempo many notes glow at once, and only the current one is bright.
 *
 * A cue marks the note that comes next (see `cueKeyframes`), on its own
 * `.tone-cue` child so it never interrupts a flash on the same element.
 *
 * Strings register too: flashing a fret sets its string vibrating from that
 * fret to the bridge (see `vibrationKeyframes`).
 */
import { TONE_ANIMATION_DEFAULT_DURATION_MS } from '../constants';
import { mod12 } from '../theory/pitch';
import type { NoteRole } from '../theory/roles';

type AnimationMode = 'pitch-class' | 'octave-specific';

type RegisterOptions = {
  /** Bind to one fretboard location, so positional flashes can target it */
  fret?: { stringIndex: number; fret: number };
  /**
   * Keep flashing on pitch-class matches even in octave-specific mode. For
   * displays that represent a degree rather than a played pitch — the scale
   * legend has no octave of its own.
   */
  anyOctave?: boolean;
};

/** A note once the next one has started: still there, as the path behind */
const TRAIL_OPACITY = 0.35;
/** How fast the played note drops to the trail when its step ends */
const DROP_MS = 60;
/** Frets pop in, so each new note catches the eye, and shrink into the trail */
const POP_MS = 120;
const POP_SCALE = 1.3;
const TRAIL_SCALE = 0.7;

/**
 * Keyframes for one flash lasting `durationMs`, of which the first `holdMs`
 * is the note being played. `pop` adds the size changes (frets only, and not
 * when animations are reduced).
 */
export const flashKeyframes = (durationMs: number, holdMs: number, pop: boolean): Keyframe[] => {
  const total = Math.max(1, durationMs);
  const hold = Math.min(Math.max(0, holdMs), total);
  const frame = (ms: number, opacity: number, scale: number, easing = 'linear'): Keyframe => ({
    offset: Math.round((ms / total) * 1e4) / 1e4,
    opacity,
    transform: pop ? `translateZ(0) scale(${scale})` : 'translateZ(0)',
    easing,
  });
  const settle = Math.min(POP_MS, hold);
  const frames = [frame(0, 1, POP_SCALE, 'ease-out'), frame(settle, 1, 1)];
  if (hold > settle) frames.push(frame(hold, 1, 1));
  frames[frames.length - 1].easing = 'ease-out';
  // Without time left for a trail, the played note just fades at the end
  if (hold + DROP_MS < total) frames.push(frame(hold + DROP_MS, TRAIL_OPACITY, TRAIL_SCALE));
  frames.push(frame(total, 0, TRAIL_SCALE));
  return frames;
};

/** The ring on the next note starts this much wider than the dot */
const CUE_SCALE = 1.8;

/**
 * Keyframes for the cue on the next note, which lasts until that note plays.
 * With `motion` it's a ring closing in at a steady rate, so it lands on the
 * beat; without, it just fades in and waits.
 */
export const cueKeyframes = (motion: boolean): Keyframe[] =>
  motion
    ? [
        { offset: 0, opacity: 0, transform: `translateZ(0) scale(${CUE_SCALE})` },
        { offset: 0.25, opacity: 0.6, transform: `translateZ(0) scale(${1 + (CUE_SCALE - 1) * 0.75})` },
        { offset: 1, opacity: 1, transform: 'translateZ(0) scale(1)' },
      ]
    : [
        { offset: 0, opacity: 0, transform: 'translateZ(0)' },
        { offset: 0.15, opacity: 0.8, transform: 'translateZ(0)' },
        { offset: 1, opacity: 0.8, transform: 'translateZ(0)' },
      ];

/** The size of a note's dot, against the ring drawn around it (index.css) */
const DOT_SCALE = 0.86;

/**
 * Keyframes for a note the next chord brings: a ring that grows from nothing
 * to the size of the dot it will be, and gets there as the chord does. The
 * other way about from the cue on a single next note, and smaller, because a
 * chord has dozens of these on the neck at once.
 */
export const arrivalKeyframes = (motion: boolean): Keyframe[] => {
  const frame = (offset: number, opacity: number, scale: number): Keyframe => ({
    offset, opacity, transform: `translateZ(0) scale(${motion ? scale : DOT_SCALE})`,
  });
  return [frame(0, 0, 0.2), frame(0.3, 0.75, 0.2 + (DOT_SCALE - 0.2) * 0.3), frame(1, 1, DOT_SCALE)];
};

/** A string is seen moving for this many steps' worth of its note, within limits */
const VIBRATION_HOLDS = 3;
const VIBRATION_MS = { min: 420, max: 1800 };

/** How long a string is seen vibrating when its note is held for `holdMs` */
export const vibrationMs = (holdMs: number): number =>
  Math.min(VIBRATION_MS.max, Math.max(VIBRATION_MS.min, holdMs * VIBRATION_HOLDS));

/**
 * Keyframes for a plucked string. A string moves far too fast to follow; what
 * the eye gets is the blur between its two extremes, so that is what's drawn
 * (`.string-wave`) and what shrinks here as the note dies away, breathing a
 * little on the way. Without `motion` the string lights up and fades, still.
 */
export const vibrationKeyframes = (motion: boolean): Keyframe[] => {
  if (!motion) {
    return [
      { offset: 0, opacity: 0.9, transform: 'scaleY(0.2)' },
      { offset: 1, opacity: 0, transform: 'scaleY(0.2)' },
    ];
  }
  const swings = 14;
  return Array.from({ length: swings + 1 }, (_, i) => {
    const t = i / swings;
    const breath = i % 2 === 0 ? 1 : 0.72;
    return {
      offset: Math.round(t * 1e4) / 1e4,
      opacity: Math.round((1 - t ** 3) * 1e3) / 1e3,
      transform: `scaleY(${Math.round(Math.exp(-2.6 * t) * breath * 1e3) / 1e3})`,
    };
  });
};

class ToneAnimationManager {
  private mode: AnimationMode = 'pitch-class';
  private reducedMotion = false;
  // "pc{pc}-oct{octave}" → elements at that exact pitch
  private byExactPitch = new Map<string, Set<HTMLElement>>();
  // pitch class (0-11) → elements in any octave
  private byPitchClass = new Map<number, Set<HTMLElement>>();
  // pitch class (0-11) → elements that ignore the octave-specific mode
  private byPitchClassAlways = new Map<number, Set<HTMLElement>>();
  // "s{stringIndex}f{fret}" → the single element at that fretboard location
  private byFret = new Map<string, HTMLElement>();
  // string index (low string = 0) → the element drawn when it vibrates
  private byString = new Map<number, HTMLElement>();
  // phrase step index → the element showing that step
  private byStep = new Map<number, HTMLElement>();
  // scroll container of the phrase steps, so the playing step stays visible
  private stepViewport: HTMLElement | null = null;
  // the neck, which shows which way through the phrase is playing
  private neck: HTMLElement | null = null;
  // element → its overlay child, resolved once at registration
  private overlays = new WeakMap<HTMLElement, HTMLElement>();
  // element → its cue child, for elements that can mark the next note
  private cues = new WeakMap<HTMLElement, HTMLElement>();
  // overlay or cue → running animation, so retriggers replace instead of stacking
  private running = new Map<HTMLElement, Animation>();

  setMode(mode: AnimationMode): void {
    this.mode = mode;
  }

  /** Flashes keep their brightness steps but drop the size changes */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private registryKey(pitchClass: number, octave: number): string {
    return `pc${pitchClass}-oct${octave}`;
  }

  getOctave(absSemitone: number): number {
    return Math.floor(absSemitone / 12);
  }

  private fretKey(stringIndex: number, fret: number): string {
    return `s${stringIndex}f${fret}`;
  }

  /**
   * Register an element as representing a semitone, optionally at a specific
   * fretboard location. Idempotent per semitone; call again with a new value
   * to move it, `clearToneClass` to remove.
   */
  applyToneClass(
    element: HTMLElement,
    absSemitone: number,
    options?: RegisterOptions
  ): void {
    if (element.dataset.toneAbs === String(absSemitone)) {
      if (options?.fret) this.registerFret(element, options.fret);
      return;
    }
    this.detach(element);

    const pitchClass = mod12(absSemitone);
    const octave = this.getOctave(absSemitone);
    const key = this.registryKey(pitchClass, octave);

    let exact = this.byExactPitch.get(key);
    if (!exact) { exact = new Set(); this.byExactPitch.set(key, exact); }
    exact.add(element);

    let byPc = this.byPitchClass.get(pitchClass);
    if (!byPc) { byPc = new Set(); this.byPitchClass.set(pitchClass, byPc); }
    byPc.add(element);

    if (options?.anyOctave) {
      let always = this.byPitchClassAlways.get(pitchClass);
      if (!always) { always = new Set(); this.byPitchClassAlways.set(pitchClass, always); }
      always.add(element);
      element.dataset.toneAnyOctave = '1';
    }

    this.cacheOverlay(element);

    element.dataset.toneAbs = String(absSemitone);
    element.dataset.toneKey = key;
    element.dataset.tonePc = String(pitchClass);
    if (options?.fret) this.registerFret(element, options.fret);
  }

  private cacheOverlay(element: HTMLElement): void {
    const overlay = element.querySelector<HTMLElement>('.tone-overlay');
    if (overlay) this.overlays.set(element, overlay);
    const cue = element.querySelector<HTMLElement>('.tone-cue');
    if (cue) this.cues.set(element, cue);
  }

  private registerFret(element: HTMLElement, fretId: { stringIndex: number; fret: number }): void {
    const key = this.fretKey(fretId.stringIndex, fretId.fret);
    if (element.dataset.toneFret === key) return;
    if (element.dataset.toneFret) this.byFret.delete(element.dataset.toneFret);
    this.byFret.set(key, element);
    element.dataset.toneFret = key;
  }

  /** Register the element drawn when a string vibrates (`null` to remove it) */
  registerString(stringIndex: number, wave: HTMLElement | null): void {
    if (wave) this.byString.set(stringIndex, wave);
    else this.byString.delete(stringIndex);
  }

  // The part of the string that sounds starts at the wire of the fret held
  // down (the nut, for an open string): the grid line after that fret's column
  private pluck(stringIndex: number, fret: number, holdMs: number): void {
    const wave = this.byString.get(stringIndex);
    if (!wave) return;
    wave.style.gridColumnStart = String(fret + 2);
    this.animate(wave, vibrationKeyframes(!this.reducedMotion), vibrationMs(holdMs));
  }

  /**
   * Register an element as the display of one phrase step. Steps are identified
   * by position in the sequence, so a phrase can revisit the same pitch without
   * the two occurrences flashing together.
   */
  registerStep(element: HTMLElement, index: number): void {
    this.clearStep(element);
    this.cacheOverlay(element);
    this.byStep.set(index, element);
    element.dataset.toneStep = String(index);
  }

  /** Remove a phrase-step element from the registry (call on unmount). */
  clearStep(element: HTMLElement): void {
    const step = element.dataset.toneStep;
    if (step === undefined) return;
    const index = parseInt(step, 10);
    if (this.byStep.get(index) === element) this.byStep.delete(index);
    delete element.dataset.toneStep;
  }

  /** Remove an element from the registry (call on unmount). */
  clearToneClass(element: HTMLElement): void {
    this.detach(element);
    delete element.dataset.toneAbs;
    delete element.dataset.toneKey;
    delete element.dataset.tonePc;
    delete element.dataset.toneAnyOctave;
  }

  private detach(element: HTMLElement): void {
    const key = element.dataset.toneKey;
    if (key) this.byExactPitch.get(key)?.delete(element);
    const pc = element.dataset.tonePc;
    if (pc !== undefined) {
      this.byPitchClass.get(parseInt(pc, 10))?.delete(element);
      this.byPitchClassAlways.get(parseInt(pc, 10))?.delete(element);
    }
    const fretKey = element.dataset.toneFret;
    if (fretKey && this.byFret.get(fretKey) === element) {
      this.byFret.delete(fretKey);
    }
    delete element.dataset.toneFret;
  }

  /**
   * Flash exactly one fretboard location — the fret a note is played on.
   * Displays that stand for the pitch class (the scale legend) light up too.
   * `holdMs` is how long the note is the one being played (its step).
   */
  flashAt(
    stringIndex: number,
    fret: number,
    durationMs: number = TONE_ANIMATION_DEFAULT_DURATION_MS,
    holdMs = 0
  ): void {
    const element = this.byFret.get(this.fretKey(stringIndex, fret));
    if (!element) return;
    this.flashElement(element, durationMs, holdMs);
    const pc = element.dataset.tonePc;
    if (pc !== undefined) {
      this.byPitchClassAlways.get(parseInt(pc, 10))?.forEach((el) => this.flashElement(el, durationMs, holdMs));
    }
  }

  /**
   * The scroll container holding the phrase steps. When set, flashing a step
   * keeps it centred so a long phrase stays readable as it plays.
   */
  setStepViewport(element: HTMLElement | null): void {
    this.stepViewport = element;
  }

  /** The neck element, so playback can say which way the phrase is going */
  setNeck(element: HTMLElement | null): void {
    this.neck = element;
  }

  /**
   * Which way through the phrase is playing: the way up, the way down, or
   * null when stopped. A `data-direction` attribute on the neck, so fading the
   * other way's notes is CSS alone — nothing re-renders as the phrase turns.
   */
  setDirection(direction: 'up' | 'down' | null): void {
    if (!this.neck) return;
    if (direction) this.neck.dataset.direction = direction;
    else delete this.neck.dataset.direction;
  }

  /** Flash the element showing step `index` of the current phrase. */
  flashStep(index: number, durationMs: number = TONE_ANIMATION_DEFAULT_DURATION_MS, holdMs = 0): void {
    const element = this.byStep.get(index);
    if (!element) return;
    this.flashElement(element, durationMs, holdMs);
    this.keepStepInView(element);
  }

  // Scrolled directly rather than via scrollIntoView: that would also scroll
  // the page, and smooth scrolling can't keep up at high tempos anyway.
  private keepStepInView(element: HTMLElement): void {
    const viewport = this.stepViewport;
    if (!viewport || !viewport.contains(element)) return;
    const overflow = viewport.scrollWidth - viewport.clientWidth;
    if (overflow <= 0) return;
    const centred = element.offsetLeft - (viewport.clientWidth - element.offsetWidth) / 2;
    viewport.scrollLeft = Math.max(0, Math.min(overflow, centred));
  }

  flashTone(
    absSemitone: number,
    durationMs: number = TONE_ANIMATION_DEFAULT_DURATION_MS,
    holdMs = 0
  ): void {
    this.elementsForTone(absSemitone).forEach((el) => this.flashElement(el, durationMs, holdMs));
  }

  /**
   * Mark the fret the next note is played on, for `durationMs`: until it
   * plays. Like `flashAt`, but the legend isn't cued — it shows what is
   * playing, not where to play next.
   */
  cueAt(stringIndex: number, fret: number, durationMs: number): void {
    const element = this.byFret.get(this.fretKey(stringIndex, fret));
    if (element) this.cueElement(element, durationMs);
  }

  /** Mark the next note wherever the current mode would flash it */
  cueTone(absSemitone: number, durationMs: number): void {
    this.elementsForTone(absSemitone).forEach((el) => this.cueElement(el, durationMs));
  }

  /**
   * Announce a note the next chord of the backing brings, everywhere it is on
   * the neck, in the colour it will have. Not outside the position practised.
   */
  cueArrival(pitchClass: number, role: NoteRole | null, durationMs: number): void {
    this.byPitchClass.get(pitchClass)?.forEach((el) => {
      const cue = this.cues.get(el);
      if (!cue || el.dataset.outside !== undefined) return;
      cue.dataset.role = String(role ?? 0);
      this.animate(cue, arrivalKeyframes(this.moves(el)), durationMs);
    });
  }

  /** Mark the phrase step that plays next */
  cueStep(index: number, durationMs: number): void {
    const element = this.byStep.get(index);
    if (element) this.cueElement(element, durationMs);
  }

  // What a pitch lights up in the current mode: every octave of it, or the
  // exact pitch plus the displays that stand for any octave
  private elementsForTone(absSemitone: number): Set<HTMLElement> {
    const pitchClass = mod12(absSemitone);
    // byPitchClass already contains the anyOctave elements
    if (this.mode === 'pitch-class') return this.byPitchClass.get(pitchClass) ?? new Set();
    const exact = this.byExactPitch.get(this.registryKey(pitchClass, this.getOctave(absSemitone)));
    return new Set([...(exact ?? []), ...(this.byPitchClassAlways.get(pitchClass) ?? [])]);
  }

  // Frets are dots and can change size; the legend and phrase steps are
  // covered edge to edge, so they only change brightness
  private moves(element: HTMLElement): boolean {
    return !this.reducedMotion && element.dataset.toneFret !== undefined;
  }

  private flashElement(element: HTMLElement, durationMs: number, holdMs: number): void {
    const overlay = this.overlays.get(element);
    if (overlay) this.animate(overlay, flashKeyframes(durationMs, holdMs, this.moves(element)), durationMs);
    const at = /^s(\d+)f(\d+)$/.exec(element.dataset.toneFret ?? '');
    if (at) this.pluck(Number(at[1]), Number(at[2]), holdMs);
  }

  // Elements without a cue child (the legend) are skipped
  private cueElement(element: HTMLElement, durationMs: number): void {
    const cue = this.cues.get(element);
    if (!cue) return;
    delete cue.dataset.role;
    this.animate(cue, cueKeyframes(this.moves(element)), durationMs);
  }

  private animate(target: HTMLElement, keyframes: Keyframe[], durationMs: number): void {
    this.running.get(target)?.cancel();
    try {
      const animation = target.animate(keyframes, { duration: durationMs });
      this.running.set(target, animation);
      animation.onfinish = () => {
        if (this.running.get(target) === animation) this.running.delete(target);
      };
    } catch { /* Web Animations API unavailable */ }
  }

  stopAll(): void {
    this.running.forEach((animation) => { try { animation.cancel(); } catch { /* noop */ } });
    this.running.clear();
  }
}

export const toneAnimationManager = new ToneAnimationManager();
