import { useEffect } from "react";
import { isProgression, setFormState, useFormStore, type FormState } from "@/store";
import {
  BACKING_FEELS, KEYS, PHRASE_MODE_GROUPS, scales, clampBeats, clampTempo, suggestedProgression, type KeyName, type PhraseMode,
} from "@/constants";
import { backingOn, barsOf } from "@/components/guitar/hooks/useBacking";
import { hasOwn } from "@/lib/own";

// The part of the setup worth sharing: what to practise, not how the neck is
// drawn. Kept in the URL hash so a copied link opens the same exercise.
type SharedPhrase = Pick<FormState, "tone" | "scale" | "phraseMode" | "bpm">;
type SharedBacking = Pick<FormState,
  "tone" | "scale" | "backing" | "progression" | "backingFeel" | "chordSevenths" | "swing" | "backingBpm">;
type Shared = SharedPhrase & SharedBacking;

const PATTERNS = new Set<string>(PHRASE_MODE_GROUPS.flatMap((group) => group.modes.map((mode) => mode.value)));

const FEELS = Object.fromEntries(BACKING_FEELS.map((feel) => [feel.value, feel.value])) as
  Record<FormState["backingFeel"], FormState["backingFeel"]>;
const CHORD_SIZES = { triads: false, sevenths: true } as const;
const SWINGS = { on: true, off: false } as const;

// A backing's link has its chart in place of a pattern: degrees of the scale,
// a bar each. `bpm` is then its tempo, in beats.
export const toUrlHash = (state: SharedPhrase | Shared): string => {
  const params = new URLSearchParams({ key: state.tone, scale: state.scale });
  if ("backing" in state && backingOn(state)) {
    params.set("chart", barsOf(state).join("-"));
    params.set("feel", state.backingFeel);
    params.set("chords", state.chordSevenths ? "sevenths" : "triads");
    params.set("swing", state.swing ? "on" : "off");
    params.set("bpm", String(state.backingBpm));
  } else {
    params.set("pattern", state.phraseMode);
    params.set("bpm", String(state.bpm));
  }
  return `#${params.toString()}`;
};

/** Settings from a URL hash; anything unrecognised is left out */
export const readUrlHash = (hash: string): Partial<Shared> => {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const shared: Partial<Shared> = {};
  const key = params.get("key");
  if (key && (KEYS as readonly string[]).includes(key)) shared.tone = key as KeyName;
  const scale = params.get("scale");
  if (hasOwn(scales, scale)) shared.scale = scale;
  const pattern = params.get("pattern");
  if (pattern && PATTERNS.has(pattern)) shared.phraseMode = pattern as PhraseMode;
  // Number("") is 0, which is no tempo at all
  const bpm = params.get("bpm") ? Math.round(Number(params.get("bpm"))) : NaN;

  const chart = params.get("chart");
  if (chart === null) {
    if (Number.isFinite(bpm)) shared.bpm = clampTempo(bpm);
    return shared;
  }
  // An empty chart is one waiting to be written; one that can't be read is
  // left out, for the one that suits the scale
  const bars = chart === "" ? [] : /^\d(-\d)*$/.test(chart) ? chart.split("-").map(Number) : null;
  shared.backing = true;
  // The one that suits the scale is kept as just that, so it still changes
  // with the scale after a reload
  const suits = shared.scale && suggestedProgression(shared.scale).bars.join() === bars?.join();
  shared.progression = isProgression(bars) && !suits ? bars : null;
  const feel = params.get("feel");
  if (hasOwn(FEELS, feel)) shared.backingFeel = feel;
  const chords = params.get("chords");
  if (hasOwn(CHORD_SIZES, chords)) shared.chordSevenths = CHORD_SIZES[chords];
  const swing = params.get("swing");
  if (hasOwn(SWINGS, swing)) shared.swing = SWINGS[swing];
  if (Number.isFinite(bpm)) shared.backingBpm = clampBeats(bpm);
  return shared;
};

/** Address-bar writes are batched: browsers rate-limit replaceState */
const WRITE_DELAY_MS = 300;

/** Open the exercise a link describes, then keep the address bar in step */
export const useShareableUrl = () => {
  useEffect(() => {
    const open = () => {
      const fromUrl = readUrlHash(window.location.hash);
      if (Object.keys(fromUrl).length === 0) return;
      // A link to a pattern or a backing plays that, not a position or chord
      // practised here before
      const exercise = fromUrl.phraseMode || fromUrl.backing;
      setFormState(exercise ? { backing: false, ...fromUrl, selectedPosition: null, selectedChordDegree: null } : fromUrl);
    };
    open();

    // replaceState never fires hashchange, so this is only ever a link pasted
    // into the address bar, or Back/Forward — the page doesn't reload for those
    window.addEventListener("hashchange", open);

    // Dragging the tempo or holding ↑ changes state many times a second;
    // Safari throws past 100 replaceState calls in 10 s
    let timer: number | null = null;
    const flush = () => {
      timer = null;
      const hash = toUrlHash(useFormStore.getState());
      if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
    };
    flush();
    const unsubscribe = useFormStore.subscribe(() => {
      if (timer === null) timer = window.setTimeout(flush, WRITE_DELAY_MS);
    });
    return () => {
      window.removeEventListener("hashchange", open);
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);
};
