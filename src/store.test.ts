import { describe, it, expect } from "vitest";
import { migrateFormState } from "./store";
import { DEFAULTS } from "./constants";

describe("migrateFormState", () => {
  it("resets removed scale names to the default", () => {
    expect(migrateFormState({ scale: "test" }).scale).toBe(DEFAULTS.SCALE);
    expect(migrateFormState({ scale: "weird" }).scale).toBe(DEFAULTS.SCALE);
  });

  it("keeps valid scales", () => {
    expect(migrateFormState({ scale: "harmonic minor" }).scale).toBe("harmonic minor");
  });

  it("renames legacy sharp keys to conventional flat names", () => {
    expect(migrateFormState({ tone: "a#" }).tone).toBe("bb");
    expect(migrateFormState({ tone: "d#" }).tone).toBe("eb");
    expect(migrateFormState({ tone: "g#" }).tone).toBe("ab");
    expect(migrateFormState({ tone: "c#" }).tone).toBe("db");
  });

  it("keeps keys that are still valid", () => {
    expect(migrateFormState({ tone: "f#" }).tone).toBe("f#");
    expect(migrateFormState({ tone: "e" }).tone).toBe("e");
  });

  it("falls back to the default key for unknown values", () => {
    expect(migrateFormState({ tone: "x" }).tone).toBe(DEFAULTS.KEY);
  });

  it("maps removed duplicate scales to their canonical names", () => {
    expect(migrateFormState({ scale: "gypsy" }).scale).toBe("double harmonic");
    expect(migrateFormState({ scale: "whole steps" }).scale).toBe("whole tone");
  });

  it("maps removed duplicate tunings to their canonical names", () => {
    expect(migrateFormState({ tuningName: "DADGBE" }).tuningName).toBe("Drop D");
    expect(migrateFormState({ tuningName: "DGDGBD" }).tuningName).toBe("Open G");
    expect(migrateFormState({ tuningName: "Nashville" }).tuningName).toBe("Standard");
    expect(migrateFormState({ tuningName: "Baritone B" }).tuningName).toBe("B Standard");
    expect(migrateFormState({ tuningName: "Baritone A" }).tuningName).toBe("A Standard");
  });

  it("falls back to the default tuning for unknown values", () => {
    expect(migrateFormState({ tuningName: "nonsense" }).tuningName).toBe(DEFAULTS.TUNING);
  });

  it("fills missing fields with defaults", () => {
    const migrated = migrateFormState({});
    expect(migrated.scale).toBe(DEFAULTS.SCALE);
    expect(migrated.tone).toBe(DEFAULTS.KEY);
    expect(migrated.bpm).toBeGreaterThan(0);
  });
});

describe("migrateFormState — v4", () => {
  it("carries 'once per tone' over to its clearer name", () => {
    expect(migrateFormState({ oncePerTone: true }).singleStringScale).toBe(true);
    expect(migrateFormState({ oncePerTone: false }).singleStringScale).toBe(false);
  });

  it("prefers an explicit new value over the old one", () => {
    const migrated = migrateFormState({ oncePerTone: true, singleStringScale: false });
    expect(migrated.singleStringScale).toBe(false);
  });

  it("drops settings that no longer exist", () => {
    const migrated = migrateFormState({ legendOnly: true, scheduleHorizon: 800 });
    expect(migrated).not.toHaveProperty("legendOnly");
    expect(migrated).not.toHaveProperty("scheduleHorizon");
  });

  it("defaults the master volume to audible and unmuted", () => {
    const migrated = migrateFormState({});
    expect(migrated.volume).toBeGreaterThan(0);
    expect(migrated.muted).toBe(false);
  });

  it("keeps a stored volume", () => {
    expect(migrateFormState({ volume: 25, muted: true }).volume).toBe(25);
    expect(migrateFormState({ volume: 25, muted: true }).muted).toBe(true);
  });
});

describe("migrateFormState — v5", () => {
  it("drops 'minimal highlight' and labels notes by name", () => {
    const migrated = migrateFormState({ minimalHighlight: true });
    expect(migrated).not.toHaveProperty("minimalHighlight");
    expect(migrated.labelMode).toBe("note");
  });

  it("keeps a stored label mode", () => {
    expect(migrateFormState({ labelMode: "interval" }).labelMode).toBe("interval");
  });
});

describe("migrateFormState — v6", () => {
  it("lights the played fret by default", () => {
    expect(migrateFormState({}).flashMode).toBe("fret");
    expect(migrateFormState({ octaveHighlight: false }).flashMode).toBe("fret");
  });

  it("keeps 'played octave only' as the octave flash mode", () => {
    const migrated = migrateFormState({ octaveHighlight: true });
    expect(migrated.flashMode).toBe("octave");
    expect(migrated).not.toHaveProperty("octaveHighlight");
  });
});

describe("migrateFormState — v7", () => {
  it("moves the old two-octaves-up default to real guitar pitch", () => {
    expect(migrateFormState({ startOctave: 6 }).startOctave).toBe(4);
  });

  it("keeps any other octave someone chose", () => {
    expect(migrateFormState({ startOctave: 3 }).startOctave).toBe(3);
    expect(migrateFormState({ startOctave: 5 }).startOctave).toBe(5);
  });

  it("keeps an octave 6 chosen since, when a later version is migrated", async () => {
    const { useFormStore } = await import("./store");
    const load = async (version: number) => {
      localStorage.setItem("formState", JSON.stringify({ state: { startOctave: 6, bpm: 140 }, version }));
      await useFormStore.persist.rehydrate();
      localStorage.removeItem("formState");
      return useFormStore.getState();
    };
    expect(await load(7)).toMatchObject({ startOctave: 6, bpm: 140 });
    expect(await load(8)).toMatchObject({ startOctave: 6, bpm: 140 });
    // Saved before v7, it was the default nobody picked
    expect(await load(6)).toMatchObject({ startOctave: 4, bpm: 140 });
  });

  it("keeps a stored sound, and starts new players on a steel-string guitar", () => {
    expect(migrateFormState({ soundType: "marimba" }).soundType).toBe("marimba");
    expect(migrateFormState({}).soundType).toBe("acoustic-steel");
  });
});

describe("sanitizeFormState", () => {
  it("replaces values the app can't use with defaults", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    const clean = sanitizeFormState({
      ...base,
      phraseMode: "jazz-hands" as never,
      soundType: "theremin" as never,
      positionSpan: 9,
      strings: 40,
      frets: -3,
      bpm: Number.NaN,
      labelMode: "colours" as never,
      selectedPosition: 0,
      swing: "yes" as never,
      glowColor: "orange",
      showNextNote: "yes" as never,
    });
    expect(clean.phraseMode).toBe(base.phraseMode);
    expect(clean.soundType).toBe(base.soundType);
    expect(clean.positionSpan).toBe(5);
    expect(clean.strings).toBe(12);
    expect(clean.frets).toBe(1);
    expect(clean.bpm).toBe(base.bpm);
    expect(clean.labelMode).toBe("note");
    expect(clean.selectedPosition).toBeNull();
    expect(clean.swing).toBe(false);
    expect(clean.glowColor).toBe(base.glowColor);
    expect(clean.showNextNote).toBe(true);
  });

  it("doesn't take a name every object has for a catalog entry", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    const inherited = { scale: "constructor", tuningName: "toString", soundType: "valueOf" } as never;
    expect(sanitizeFormState({ ...base, ...(inherited as object) })).toEqual(base);
    // Stored by an older version, it goes through the migration instead
    expect(migrateFormState(inherited)).toEqual(base);
  });

  it("keeps everything valid as it is", async () => {
    const { sanitizeFormState } = await import("./store");
    const state = { ...migrateFormState({}), phraseMode: "thirds" as const, soundType: "bass" as const, strings: 7, bpm: 999, reverb: "high" as const, glowColor: "#123abc" };
    expect(sanitizeFormState(state)).toEqual(state);
  });

  it("falls back to the normal room for a Room setting it doesn't know", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect(sanitizeFormState({ ...base, reverb: "cathedral" as never }).reverb).toBe("normal");
    expect(sanitizeFormState({ ...base, reverb: "toString" as never }).reverb).toBe("normal");
    expect(sanitizeFormState({ ...base, reverb: undefined as never }).reverb).toBe("normal");
    expect(sanitizeFormState({ ...base, reverb: "off" }).reverb).toBe("off");
  });
});

describe("the Room setting", () => {
  it("starts at normal, and survives a migration", () => {
    expect(migrateFormState({}).reverb).toBe("normal");
    expect(migrateFormState({ reverb: "low" }).reverb).toBe("low");
  });

  it("is filled in for state stored before it existed, without a version bump", async () => {
    const { useFormStore } = await import("./store");
    const { reverb: _, ...stored } = { ...migrateFormState({}), bpm: 140 };
    localStorage.setItem("formState", JSON.stringify({ state: stored, version: 8 }));
    await useFormStore.persist.rehydrate();
    expect(useFormStore.getState().bpm).toBe(140);
    expect(useFormStore.getState().reverb).toBe("normal");

    localStorage.setItem("formState", JSON.stringify({ state: { ...stored, reverb: "loud" }, version: 8 }));
    await useFormStore.persist.rehydrate();
    expect(useFormStore.getState().reverb).toBe("normal");
    localStorage.removeItem("formState");
  });
});

describe("chord practice settings", () => {
  it("turns a stored Chord arpeggio pattern into practising that chord", () => {
    expect(migrateFormState({ phraseMode: "chord-arp", selectedChordDegree: 4 })).toMatchObject({
      phraseMode: "full-scale",
      selectedChordDegree: 4,
    });
    // With no chord selected, it played the tonic chord
    expect(migrateFormState({ phraseMode: "chord-arp" })).toMatchObject({
      phraseMode: "full-scale",
      selectedChordDegree: 1,
    });
    expect(migrateFormState({ phraseMode: "thirds" }).selectedChordDegree).toBeNull();
  });

  it("starts with triads played straight, and falls back to that", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect(base).toMatchObject({ chordSevenths: false, arpShape: "straight" });
    expect(sanitizeFormState({ ...base, arpShape: "zigzag" as never }).arpShape).toBe("straight");
    expect(sanitizeFormState({ ...base, arpShape: "rolling" }).arpShape).toBe("rolling");
    expect(sanitizeFormState({ ...base, chordSevenths: "yes" as never }).chordSevenths).toBe(false);
    expect(sanitizeFormState({ ...base, labelMode: "chord" }).labelMode).toBe("chord");
  });
});

describe("fading what the phrase won't play", () => {
  it("starts off, and falls back to off", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect(base.fadeUnplayed).toBe(false);
    expect(sanitizeFormState({ ...base, fadeUnplayed: true }).fadeUnplayed).toBe(true);
    expect(sanitizeFormState({ ...base, fadeUnplayed: "yes" as never }).fadeUnplayed).toBe(false);
  });
});

describe("how the notes are drawn", () => {
  it("colours by degree unless told otherwise, and remembers fingers as labels", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect(base.noteColors).toBe("degree");
    expect(sanitizeFormState({ ...base, noteColors: "root" }).noteColors).toBe("root");
    expect(sanitizeFormState({ ...base, noteColors: "rainbow" as never }).noteColors).toBe("degree");
    expect(sanitizeFormState({ ...base, labelMode: "finger" }).labelMode).toBe("finger");
  });
});

describe("the metronome's settings", () => {
  it("start off, and drop anything that isn't a number of notes", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect([base.clickEvery, base.countIn]).toEqual([0, false]);
    expect(sanitizeFormState({ ...base, clickEvery: 4, countIn: true })).toMatchObject({ clickEvery: 4, countIn: true });
    expect(sanitizeFormState({ ...base, clickEvery: 7 as never, countIn: "yes" as never })).toMatchObject({ clickEvery: 0, countIn: false });
  });
});

describe("the old Russian tuning", () => {
  it("moves to Russian 7-String with seven strings", () => {
    expect(migrateFormState({ tuningName: "Russian", strings: 6 })).toMatchObject({
      tuningName: "Russian 7-String",
      strings: 7,
    });
  });

  it("migrates from a version-8 save, and keeps a stored octave valid for DEAD", async () => {
    const { useFormStore } = await import("./store");
    const stored = { ...migrateFormState({}), tuningName: "Russian", strings: 6 };
    localStorage.setItem("formState", JSON.stringify({ state: stored, version: 8 }));
    await useFormStore.persist.rehydrate();
    expect(useFormStore.getState().tuningName).toBe("Russian 7-String");
    localStorage.removeItem("formState");
    expect(migrateFormState({ tuningName: "DEAD", startOctave: 4 })).toMatchObject({ tuningName: "DEAD", startOctave: 4 });
  });
});

describe("the backing's settings", () => {
  it("start off, with the chart left to the scale", () => {
    const base = migrateFormState({});
    expect(base).toMatchObject({ backing: false, progression: null, backingFeel: "strummed", backingBpm: 90 });
  });

  it("keep a chart that can be played, an empty one too, and drop anything else", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    const kept = (progression: unknown) => sanitizeFormState({ ...base, progression: progression as never }).progression;
    expect(kept([1, 5, 6, 4])).toEqual([1, 5, 6, 4]);
    expect(kept([])).toEqual([]);
    for (const bad of [[0], [8], [1.5], ["1"], "1-4", { length: 1 }, Array(17).fill(1)]) expect(kept(bad)).toBeNull();
  });

  it("fall back for a feel there isn't, and keep the tempo in range", async () => {
    const { sanitizeFormState } = await import("./store");
    const base = migrateFormState({});
    expect(sanitizeFormState({ ...base, backing: "yes" as never, backingFeel: "constructor" as never, backingBpm: 900 }))
      .toMatchObject({ backing: false, backingFeel: "strummed", backingBpm: 240 });
  });
});
