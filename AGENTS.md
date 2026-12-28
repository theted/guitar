# AGENTS.md — Guitar Scale Finder

Orientation for agents working in this codebase. It describes what the code
does today; if you change the architecture, update this file in the same commit.

## Project overview

An interactive fretboard for learning scales: pick a key and a scale, see it on
a configurable neck, hear phrases played back on it, practise position boxes
and diatonic chords, and solo over a backing of chords.

**Stack:** React 19 · TypeScript · Vite · Zustand (persisted) · Tailwind CSS 4 ·
Radix UI (select only) · Web Audio API. Animations are hand-rolled with the Web
Animations API — there is no animation library.

**Commands**

```bash
npm start          # dev server on http://localhost:5173
npm run build      # tsc -noEmit && vite build
npm run test       # vitest, watch mode
npm run test:run   # vitest, single run
npm run coverage   # vitest run --coverage
npm run lint       # eslint src
npm run typecheck  # tsc --noEmit
npm run check      # lint + typecheck + tests, what CI runs on every PR
```

`@/` is a path alias for `src/` (see `vite.config.ts` and `tsconfig.json`).
Nearly every import uses it.

## Directory structure

```
src/
├── App.tsx                     # Layout, audio warm-up, global effects
├── store.ts                    # Zustand store + persistence migrations
├── scheduler.ts                # Audio scheduling + rAF UI sync
├── phrases.ts                  # Phrase pattern generators
├── music.ts                    # keyToOffset, getScalePitchClasses
├── audio/
│   ├── index.ts                # playSemitoneAt + re-exports
│   ├── context.ts              # AudioContext, master bus, voice registry
│   ├── synthesis.ts            # Voice construction (oscillators, envelopes, FX chain)
│   ├── envelope.ts             # Envelope timing and stop plans, pure (tested without Web Audio)
│   ├── effects.ts              # Reverb / distortion / delay nodes (cached)
│   ├── pluck.ts                # Karplus-Strong plucked strings, rendered + cached
│   ├── click.ts                # playClickAt: the metronome's knock
│   └── presets.ts              # SoundType and the 19 sound configs
├── theory/
│   ├── pitch.ts                # mod12, relativeTo — the pitch-class primitives
│   ├── spelling.ts             # Enharmonic spelling (Bb vs A#) per key
│   ├── intervals.ts            # Interval names (P1, m3, …)
│   ├── chords.ts               # Diatonic chords for heptatonic scales
│   ├── harmony.ts              # The chords to solo over with any scale, and its notes named from them
│   ├── backing.ts              # A chart of those chords as notes for a guitar and a bass
│   ├── positions.ts            # String base notes, fretboard range, position boxes
│   ├── fingering.ts            # Which string/fret each phrase note is played on
│   ├── roles.ts                # What a note does in the scale or chord (root, 3rd, 5th, 7th): its colour
│   └── metronome.ts            # Which steps click, and how long a count-in beat is
├── constants/
│   ├── scales.ts  tones.ts  tunings.ts  phrases.ts  backing.ts   # catalogs + UI groupings
│   ├── defaults.ts  scheduler.ts  animation.ts
│   └── index.ts                # the import surface: `from "@/constants"`
├── hooks/
│   ├── usePlayback.ts          # Playback orchestration (owns the phrase)
│   ├── useKeyboardShortcuts.ts # Space / Escape / arrow keys / B / F / ?
│   ├── useStandView.ts         # Stand view: asked for, or a screen too short for the page
│   ├── useWakeLock.ts          # Keeps the screen on while playing or in stand view
│   ├── useMediaQuery.ts        # and the breakpoints the layout shares with the CSS
│   └── useModalDialog.ts       # Escape, focus trap and focus return for the dialogs
├── components/
│   ├── Header.tsx              # Key row, title (= scale picker), scale legend
│   ├── KeyStrip.tsx            # The twelve keys: in the header, under the neck in stand view
│   ├── Transport.tsx           # Bottom bar: play, pattern, octaves, tempo, metronome, sound, volume
│   ├── PlaySwitch.tsx          # Phrase or Backing: what Play plays
│   ├── BackingChart.tsx        # The backing's chart, in place of the phrase strip
│   ├── HelpDialog.tsx          # The help page: what everything does, and the keys
│   ├── controls/               # Settings drawer (SetupControls), shared option and shortcut lists
│   ├── guitar/                 # The neck, its toolbar, and the phrase strip (shown in Transport)
│   │   ├── geometry.ts         # Fret spacing, inlays, string gauges, the stand view's zoom
│   │   └── hooks/              # Fretboard geometry, phrase events, the selected chord, the backing
│   └── ui/                     # Picker (Radix select), knob, lamp switch, segmented, stepper, slider, swatches
├── lib/tone-animation.ts       # Flash registry (frets, legend, phrase steps)
├── lib/notation.ts             # pretty(): "Bb" → "B♭" for display only
├── fonts/                      # Archivo and its fonts.css; index.html preloads the latin file
├── types/music.ts              # Branded number types
└── integration/                # Cross-module tests
```

## Core systems

### 1. Pitch conventions

- **Pitch classes are E-rooted**: `e=0, f=1, f#=2, g=3, g#=4, a=5, a#=6, b=7,
  c=8, c#=9, d=10, d#=11` (`constants/tones.ts`). This matches the open low-E
  string and is the convention everywhere except `theory/spelling.ts`, which
  converts to C-rooted internally.
- **Absolute semitones are measured from E4 = 0**. Notes below it are negative
  and completely ordinary — standard tuning at start octave 4 puts the low E at
  `-24`. Never use bare `% 12` on an absolute semitone; use `mod12` from
  `theory/pitch.ts`.
- **Scales are interval arrays**: `major: [2,2,1,2,2,2,1]`.
  `getScalePitchClasses` turns those into cumulative pitch classes
  `[0,2,4,5,7,9,11]`, relative to the tonic.
- **Degrees are 1-based in the UI, 0-based in arrays**: `pcs[degree - 1]`.

### 1b. Spelling and degrees

Every note is spelled on the letter of the degree it's read as (`degreeSteps`
in `theory/intervals.ts`): one letter per degree for seven-note scales; ♭5 for
the blues note, ♯4 when there's no 4th (lydian, whole tone), ♯5 when there's
no 5th to flatten against, and diminished by its degrees too.

The scale is spelled from its **display tonic** (`getDisplayTonic`), the way
key signatures work: D♭ minor is written C♯ minor, A♭ minor G♯ minor. The
title shows that tonic; the key row keeps the key that was picked. A blues ♭5
doesn't count towards renaming (E♭ blues stays E♭, writing its blue note A).
Where no name of the tonic avoids Cb/Fb/E#/B# or doubles, seven-note scales
keep the awkward note (as key signatures do) and smaller scales fall back to
plain sharps/flats; `spelling.test.ts` sweeps all scales × keys and lists
those cases. `getDegreeNames(key, pcs)` drives the legend and the "Degrees"
label mode, so letters and labels agree.

### 2. Fretboard geometry (`theory/positions.ts`, `hooks/useFretboard.ts`)

`getStringBaseNotes(tuning, strings, startOctave)` returns the open-string
pitches **low string first**. The highest string sits near the start octave's
E (between A below and G♯ above: octave 4 puts every guitar tuning at concert
pitch, e.g. D standard's top D at D4) and each lower string is placed in the
octave below its neighbour, so the result is always sorted ascending (equal
only for unison strings, which `unisonTunings` places by hand) — a contract the renderer and the position engine rely on.

`useFretboard()` is the single source of the on-screen neck: `baseNotes`,
`frets`, `lowest`, `highest`. Anything that must agree with what the user sees
reads it from there rather than recomputing from the store.

`getScalePositions` builds the classic box positions: every scale note inside a
fixed fret window, anchored on each scale tone of the lowest string.
Identical boxes are merged, so position *numbers* can differ between spans;
changing the span keeps the box starting at the same fret (`positionAtFret`).
While a position is selected the transport swaps Pattern and Octaves, which
don't apply, for the box being practised and a way back to patterns.

### 3. Phrases (`phrases.ts`)

`modeBuilders` is an exhaustive `Record<PhraseMode, OctBuilder>`; each builder
returns one octave of **relative** semitones and `buildRelSequence` expands it
across octaves (plus the descent).

Two functions place that abstract shape onto the actual neck:

- `getPhraseRootAbs(keyOffset, lowestAbs)` — the lowest tonic that exists on the
  neck. Phrases are offsets from this, so they follow the tuning and start
  octave instead of being pinned to E4.
- `getPlayableOctaves(pcs, mode, requested, withDesc, rootAbs, highestAbs)` —
  the largest span whose top note is still under the top fret. It measures the
  generated sequence rather than assuming `octaves × 12`, because some modes
  (`sixths`) reach above their octave.

Adding a mode: add it to the `PhraseMode` union **and** to
`PHRASE_MODE_GROUPS` in `constants/phrases.ts` (a mode missing from the groups
is unreachable in the UI), then add a builder to `modeBuilders`. The exhaustive
`Record` makes a missing builder a type error. `constants/groups.test.ts` guards
the catalog/grouping correspondence.

### 3b. Chord practice (`theory/chords.ts`, `useSelectedChord`)

Heptatonic scales get diatonic chords, as triads or (Triads | 7ths,
`chordSevenths`) 7th chords. Selecting one in the `ChordStrip` makes it what
Play practises, the way selecting a position does: the transport swaps
Pattern for an "Arpeggio" chip and a Shape picker (`arpShape`), and the phrase
is built from the chord's tones (`getChordArpOffsets`) with an `ArpShape`
builder (`arpBuilders` in `phrases.ts`; `buildRelSequence` takes a scale
`PhraseMode` or an `ArpShape`). With a position selected too, the box path is
filtered to the chord's tones: its shape in that position. Picking a chord
while idle strums it (`strumChord` → `scheduler.strumNow`).

`useSelectedChord()` is the one source of the selected chord — tones, root and
`chordRelativeNames` labels (R ♭3 5 ♭7, the rest of the scale as 9 11 13) —
for the neck, legend, transport and playback. The "Chord" label mode is
offered only while a chord is selected; a stored `chord` reads as Degrees
otherwise.

### 3c. The backing (`theory/harmony.ts`, `theory/backing.ts`, `useBacking`)

With `backing` on, Play strums a chart instead of playing a phrase. The chart
(`progression`) is a list of scale degrees, one to a bar, so it follows the key
and scale; `null` means none has been picked, and `suggestedProgression` gives
the one that suits the scale. Read it with `barsOf`, and whether it's on with
`backingOn`: a scale with no chords (`hasHarmony`) has no backing, whatever the
setting says.

`getHarmony(key, scale)` gives the seven chords to write it with. Seven-note
scales make their own, five-note ones borrow from the scale they come from, and
the blues has dominant sevenths. So a chord can have **notes the scale hasn't**
(the 3rd of A7 in A blues): `useStringNotes` gives those a role, a degree name
and the chord's spelling, though `isSelected` and `degree` say they're outside
the scale.

`buildBacking` turns the chart into one step per eighth, each with what the
guitar and bass play on it. They go through the phrase player as phrase events
with `backing` set, so looping, the click, the count-in and live changes are the
ones phrases have; only where a change resumes differs (`resumeBacking`: it
keeps its place in the bar). The guitar has the chosen sound, the bass its own.
Each string is a voice of its own (`backingString`), damped when the chord
changes, so a backing never cuts a note played on the neck.

`usePlayhead` is the bar and beat being heard, a store of its own because it
isn't a setting. `useShownChord()` is the chord in that bar, or the practised
chord with the backing off: use it for anything drawn on the neck, and
`useSelectedChord()` for what Play arpeggiates. It changes once a chord, so the
neck re-renders on chord changes and not on beats. On the last beat before a
change `cueArrival` rings the notes the next chord adds, in the colour they'll
have.

### 4. Audio (`audio/`)

```
oscillators → layer gains ┐
plucked string buffer ─────┴→ [filter] → [distortion] → [delay] → voice envelope ┬→ dry ───────────────────────────────────────→ master bus → destination
                                                                                 └→ send → shared room reverb → reverb return ┘
```

- **Reverb is shared, one convolver per room** (`effects.ts`). A room
  (`roomSize`/`damping`) is a single ConvolverNode, created the first time a
  sound needs it and kept for the AudioContext's lifetime, feeding the reverb
  return bus (`getReverbBus()` → master bus, so volume and mute apply to
  tails). Voices *send* their enveloped output into it; `reverbRouting(config)`
  decides how much, to which room. A sound with `effects.reverb` keeps its
  designed balance (dry `1 − wet`, send `wet`); every other sound stays at dry
  1 and sends `DEFAULT_ROOM_SEND` (0.1, ~32 dB under the dry sound) into
  `DEFAULT_ROOM` (0.3 / 0.5, also the nylon guitar's room), so all sounds sit
  in one space. Cleanup disconnects only the voice's own nodes (envelope, dry,
  send), never a room, so a tail rings out after its voice has stopped (Stop
  included). Never create a convolver per note.
- **The Room setting** (`reverb` in the store: off / low / normal / high →
  `REVERB_LEVELS` 0 / 0.5 / 1 / 1.8) is the reverb return level, applied from
  `App` with `setReverbLevel` like the volume: ramped, nothing per note, and it
  reaches tails already ringing. Normal is the balance the sounds were
  designed with. At Off voices send nothing, so no reverb runs at all.

- **Plucked sounds** (the guitars and basses) set `pluck` instead of oscillator
  `layers`: `pluck.ts` renders each note once by Karplus-Strong synthesis (a
  noise burst circulating in a one-period delay line with a damping filter,
  fractionally tuned, within 5 cents across the neck) and caches the buffer
  per sound and pitch. A plucked note rings on for up to `pluck.length`
  (three steps' worth), like a string you don't damp.
- Voice stealing fades the old voice **at the new note's start time**, not
  when the new note is scheduled (up to a lookahead window earlier).
- The neck plays at real pitch: octave 4 (top string) is guitar, 2 is bass —
  `concertOctave()` in `constants/tunings.ts`. Choosing a tuning sets its
  string count and, between guitar and bass, its octave.

- `playSemitoneAt(semitone, atTime, { duration, type })` is the only entry point.
  `level` and `backingString` are for the backing. `prepareSemitone` renders a
  plucked note ahead of time: a chord's worth takes ~100 ms the first time.
- Every voice (and the reverb return) connects to the **master bus**
  (`getMasterBus()`), not to `destination`, so `setMasterVolume(0–1)` affects
  sounding notes and tails and costs nothing per note.
- Voice stealing per pitch plus a hard `MAX_POLYPHONY` cap keep the node graph
  bounded, and the rooms are shared. Reverb impulses and distortion curves are
  cached — generating them per note was measurably expensive.
- Frequency: `440 * 2^((semitone - 5) / 12)` (A4 is 5 semitones above E4).
- Envelope ramps are exponential and never target zero or a negative time; a
  negative release time used to throw and silence the first playback entirely.
- **A voice lasts until its envelope is silent, not until its step ends**
  (`envelopeTimes` in `envelope.ts`). The release fades over the tail of the
  note but never starts before the decay is over and always runs its full
  length, so a note lasts `max(duration, attack + decay + release)`: a short
  bell rings for 2.4 s. Sources stop, and the voice leaves `activeVoices`, only
  after that end.
- A layer's envelope is the master one with the layer's overrides, and **every
  level is scaled by `layer.gain`** (`layerEnvelope`) — attack and sustain
  alike, so a quiet partial stays quiet.
- `voice.stop(time)` (`stopPlan`): a voice that hasn't started by then never
  sounds (gains held at `SILENT`, sources stopped at their start); a sounding
  one fades linearly to zero over `VOICE_STOP_RAMP_SEC` as its sources stop;
  one that has rung out is only unregistered. Envelope gains rest at `SILENT`,
  never at the GainNode default of 1.

Adding a sound: add the key to `SoundType` and a config to `SOUND_PRESETS`
(both in `audio/presets.ts`), then add it to `SOUND_GROUPS` in
`components/controls/options.ts`.

### 5. Scheduler (`scheduler.ts`)

Chris Wilson's "two clocks" pattern, with one public entry point per use case:

```ts
scheduler.startPhraseSession(events, onUiNote, soundType, loopDurationSec?) // → sessionId
scheduler.triggerNow(abs, durationMs, soundType, onUiNote)                  // fret clicks
scheduler.strumNow(abses, gapMs, durationMs, soundType, onUiNote)          // a picked chord
scheduler.strumBackingNow(notes, soundType)                                // a chord written into the chart
scheduler.stopSession(id) / scheduler.stopAll()
```

- Audio nodes are created only for events inside a rolling
  `SCHEDULE_AHEAD_SEC` (150 ms) window, refilled by a `setTimeout` tick — never
  all at once.
- UI callbacks fire from `requestAnimationFrame` when `getHeardTime()` (the
  audio clock less the output latency, large on Bluetooth) reaches each event's
  time, so notes light up as they're heard. Schedule by `getCurrentTime`, show
  by `getHeardTime`.
- Events more than `STALE_THRESHOLD_SEC` in the past are skipped, sound and
  highlight alike, so a tab that was in the background doesn't play a burst.
- Looping repeats the event list natively (`loopDurationSec`) rather than
  pre-generating repeats.

**Metronome and count-in** (`theory/metronome.ts`, `clickEvery`, `countIn`).
A click is scheduled along with the step it falls on (`onScheduled` →
`onStep` → `clickOn`), so it can't drift from the notes, and turning it on or
off reads the store at that moment without restarting the phrase. Steps are
counted from Play across passes *and* across live changes
(`stepsBeforeResume`), so a change of key or tempo doesn't move the beat.
`leadIn` in `usePlayback` puts four clicks before the phrase and cues its first
note for the whole count; a change during the count silences it and starts it
again once nothing has changed for `RECOUNT_DELAY_MS`. `playClickAt` gives each
click its own pitch far below any string, because a new voice on a pitch ends
the last one there.

`PlaybackEvent` carries `index` (position in the sequence) and optionally
`stringIndex`/`fret` when the event targets one specific fret, or `backing`: the
notes to play on that step instead of `abs`.

### 6. Highlighting (`lib/tone-animation.ts`)

Elements register themselves once and are flashed by lookup — no DOM queries or
class toggling per note. Three registries:

| Register | Flash | Used by |
|---|---|---|
| `applyToneClass(el, abs, { fret })` | `flashTone(abs)` / `flashAt(string, fret)` | frets |
| `applyToneClass(el, abs, { anyOctave: true })` | `flashTone(abs)` in either mode | scale legend |
| `registerStep(el, index)` | `flashStep(index)` | phrase strip |

What lights up is the `flashMode` setting. In `fret` (the default) phrases are
fingered by `theory/fingering.ts` (start at the nut, cross strings rather than
shift, shift as little as possible), so every event carries a `stringIndex`/
`fret` and plays through `flashAt`. Fret clicks pass their location too.
`flashAt` also lights the pitch's `anyOctave` elements (the legend). Position
practice always uses its box path. The other two modes flash by pitch through
the registry modes: `pitch-class` flashes every octave of a note,
`octave-specific` only the exact pitch. `anyOctave` elements opt out of
that restriction — the legend shows degrees, not pitches, so it lights up
whichever octave is playing. Every registered element needs a
`<span className="tone-overlay" />` child; that's what animates.

A flash has two parts (`flashKeyframes`). The note being played is at full
strength for its step (`stepSec` on phrase events), and a fret pops in. It
then drops to a dim, smaller trail that fades out over the Note glow length.
At a fast tempo many notes glow at once, and only the current one is bright.
Reduce motion keeps the brightness steps but drops the size changes. The
colour is the `--glow` token, set from the Glow colour setting in `App`. The
legend and phrase steps tint by blending (multiply on light, screen on dark),
so the preset colours are saturated rather than pale.

The next note of a phrase is **cued** while the current one plays (the
Show the next note setting, on by default). `playNote` looks up the step after
it (`phraseRef` in `usePlayback`; after the last step it wraps to the first
when looping) and calls `cueAt` / `cueTone` / `cueStep` for the current step's
length. A cue animates a second child, `<span className="tone-cue" />`, so it
never interrupts a flash. On frets it's a ring that closes in and lands on the
beat (`cueKeyframes`); on phrase steps it's an outline. Elements without that
child aren't cued: the legend shows what is playing, not where to play next.

**Fade notes the phrase won't play** (`fadeUnplayed`, off by default) turns
the scale notes playback won't light into hollow rings, like those outside a
position. `phraseCoverage` (`guitar/phraseCoverage.ts`) mirrors `playNote`:
a fingered event covers its fret, any other its pitch, or with "every octave"
its pitch class. It also records which way through the phrase each fret is
played. The phrase turns at its first note farthest from where it started
(`phraseTurn`): the top of a run up, the bottom of Sequence down. `GuitarNeck`
recomputes it only when the phrase changes and each fret carries
`data-played` (`up` / `down` / `both` / `none`). While playing, `playNote`
sets `data-direction` on the neck (`toneAnimationManager.setDirection`) and
CSS fades the other way's frets, so nothing re-renders as the phrase turns;
stopped, the neck shows both. Faded notes keep their colour as a ring: the
root's amber, the third's blue and so on.

### 7. State (`store.ts`)

One persisted Zustand store. Read with selectors (`useShallow` for objects),
write with `setFormState`. Nothing needs to stop playback first: a change
while a phrase plays (key, scale, chord, position, pattern, tempo, sound,
tuning…) is picked up live — see below.

Persistence is versioned (currently 9). `migrateFormState` keeps only fields
that still exist in `initial`, so settings dropped in a past version don't
linger in localStorage, and maps renamed fields via `RENAMED_FIELDS`. Add to
both when you rename or remove a setting, and bump the version.
Separately, `sanitizeFormState` runs on every load (persist `merge`), so a
value the app can't use (an unknown sound, an out-of-range string count)
falls back to its default instead of breaking the page.

## Keyboard

Shortcuts listen in the capture phase. A control focused by a *mouse click*
doesn't swallow Space or the arrows (Space still plays); one reached by the
keyboard (`:focus-visible`) keeps its native keys. Text fields, open pickers
and the dialogs (settings, help) get no shortcuts. Escape always stops. `?`
opens help. The shortcut lists shown in Settings and Help live in
`controls/shortcuts.tsx`; keep them in step with the handlers.

The neck is an ARIA grid (`GuitarNeck`) with one roving tab stop — the tonic
of the lowest string until it's been used. `neckNavigation.ts` maps keys to
cells by what's on screen (rows as drawn, mirrored for left-handed), Enter or
Space plays the cell (it clicks it), Shift + arrow moves and plays. The global
shortcuts leave a keyboard-focused `gridcell` alone.

## Component tree

```
App
├── Header                    what: KeyStrip · title/scale picker · ScaleLegend (flashes) · LabelPicker when wide
├── Guitar                    how it's shown
│   ├── ChordStrip            diatonic chords, Triads | 7ths (heptatonic scales only); with the backing on,
│   │                         the chords its chart is written with
│   ├── PositionStrip         position boxes
│   ├── LabelPicker           notes / degrees / intervals (/ fingers in a position, / chord with a chord)
│   ├── GuitarNeck → Board + GuitarString → StringFret
│   └── FretMarkers           fret numbers
├── Transport                 play: PhraseStrip (the phrase note by note) or BackingChart above
│                             play/pause · PlaySwitch over pattern · octaves · lamps | tempo · click | sound · volume
│                             (a chord: arpeggio · shape; a position: the box; the backing: progression · feel)
├── ControlsPanel (drawer)
│   └── SetupControls         instrument · sound · positions · display · keyboard
└── HelpDialog                the help page, from the header's Help button or ?
```

`usePlayback()` lives in `App` and owns everything about playback: the phrase
events, the player session and note flashes. It hands `playNote` and `events`
down to `Guitar`.

`usePhrasePlayer` keeps playing through changes. When the events, loop or
sound change mid-phrase, `nextStep` finds the next step that hasn't sounded and
when it was due; voices scheduled after *now* are cancelled
(`stopVoicesStartingAfter`) while sounding notes ring on, and the new phrase
starts at that step on that beat (`startPhraseSession(…, startIndex)`). A tempo
change takes effect from the next note; a key change carries on mid-run.
A single pass on its last note carries on only if the change takes it further
(`resumePoint`): Loop turned on goes round again, and a longer phrase plays on
into its new steps, on the beat after the last step (a descending run that
just landed on the tonic goes on from the loop's second note). A single pass
that plays to its end lets its last notes ring out; only `stop()` (and a
phrase becoming empty) silences them. `stopAllPlayback` (the player's `stop()`
plus silencing fret clicks and flashes) is stable, safe while idle, and always
leaves `isPlaying` false.

With swing, an odd-length phrase holds its last note for the whole beat
(long + short), so the phrase is a whole number of beats and every loop pass
starts on the beat; there is still one event per displayed step.

### Stand view

`useStandView()` is on when the reader asks for it (`standView`, the header
button or F) or the screen is at most 520 px high, a phone on its side. `App`
sets `.stand`, which gives the neck the height (`--around` is what the page
needs around it) and a one-row header; `Transport` is `compact`; the keys and
labels move under the neck. With a position selected the neck zooms to its box
and a fret either side (`aroundPosition`, `zoomedWidth`).

## Performance notes

The fretboard renders ~150 fret elements. What keeps it smooth:

- `React.memo` on `StringFret`, `GuitarString`, `GuitarNeck`, `PhraseStep`, with
  memoized descriptors so unrelated store changes skip them entirely.
- Flashes go through the animation registry, never through React state — no
  component re-renders while a phrase plays. The backing re-renders its chart on
  the beat and the neck when the chord changes.
- `playNote` reads trail settings via `useFormStore.getState()` at call time so
  the callback identity stays stable; otherwise dragging the trail slider would
  re-render the whole fretboard.
- `contain` and `translateZ(0)` on the containers (`index.css`).
- Each fret's look is a `data-state` attribute (`root`, `scale`, `chord`,
  `chord-root`, `muted`, `off`) and a `data-role`, styled in `index.css`, not a
  class string.
- A string's vibration is one WAAPI transform on its own element, from the fret
  being played (`toneAnimationManager`), so nothing is laid out again.

## Visual system

Tokens live at the top of `index.css` and are exposed to Tailwind through
`@theme inline` (so utilities resolve them where they're used). Type is
Archivo; its width axis (`.type-title`, `.type-wide`) stands in for a second
typeface.

Colour is information. `noteRoles` (`theory/roles.ts`) gives the root, third,
fifth and seventh a colour each (`data-role`: amber, blue, green, purple) and
leaves the rest bone; with a chord selected they count from its root. The
colours keep at least ΔE 10 between any two under protanopia, deuteranopia and
tritanopia, and dark ink on each has a contrast of 5.4:1 or more, so check both
before changing one. Colour is never the only cue: the root is pick-shaped, and
the legend beside the title names every note. `noteColors: 'root'` colours only
the root.

Breakpoints in arbitrary variants are in rem (`min-[75rem]:`): Tailwind sorts
its own rem breakpoints and px ones wrongly against each other.

Left-handed mode is `dir="rtl"` on the neck's scroll container; the neck CSS
uses logical properties only, so nothing else changes. Keep it that way.

The neck is drawn from `guitar/geometry.ts`: `neckColumns` gives the board, the
strings and the fret numbers the same grid, with frets narrowing towards the
body. Wood, nut, wires and inlays are a single `Board` layer behind the strings.

## Testing

51 test files, ~1100 tests, all under `src/` next to what they test, plus
`src/integration/` for cross-module behaviour. `vitest` + Testing Library +
jsdom. On Node 22+ the test workers run with `--no-experimental-webstorage`
(`vite.config.ts`); otherwise Node's own empty `localStorage` shadows jsdom's. jsdom has no
Web Audio and no Web Animations API — audio and animation
tests mock `Element.prototype.animate` and the `./audio` module.

Prefer exact expected values over shape assertions: the spec tables in
`theory/positions.test.ts` and `phrases.test.ts` are the pattern to follow.

## Pitfalls

1. **E4 = 0, not E0.** Absolute semitones go negative below it.
2. **Never bare `% 12`** on an absolute semitone — use `mod12`/`relativeTo`.
3. **Phrases are anchored to the neck**, not to the key offset. If you build
   note positions from a key, run them through `getPhraseRootAbs` first.
4. **`getStringBaseNotes` returns low string first**; render order (which can be
   flipped by `lowAtBottom`) is a separate concern handled by
   `useRenderedStrings`.
5. **Adding a catalog entry means two places**: the catalog and its UI grouping.
6. **Don't add a store field without a control that reads it** — three settings
   in this codebase were persisted and adjustable but wired to nothing.
