# Guitar Scale Finder

An interactive web application for visualizing and practicing guitar scales. Learn scales across different tunings, hear them played back with various instruments, and explore different musical patterns and phrases.

![Guitar Scale Finder playing A minor in standard tuning: position 4 boxed at frets 5–9, the sounding note glowing and the next one ringed](docs/screenshot.png)

## Overview

Guitar Scale Finder is a React-based educational tool that helps guitarists visualize, understand, and practice scales on a virtual fretboard. The app features interactive playback, customizable instrument configurations, and a variety of musical patterns to help you master scales in any key.

## Features

### Scale & music theory
- 24 scales including major, minor, pentatonic, blues and the modes
- All 12 keys, spelled correctly for the key (F major shows Bb, not A#)
- Scale notes highlighted on the fretboard with their degree and interval name
- Diatonic chord strip: select a chord to see its tones on the neck
- Scale positions (boxes) with a selectable hand span, for one-position practice
- The spelled scale with each note's interval, lit up as it sounds
- Label the neck with note names, scale degrees, intervals or, in a position, the finger that frets each note
- Notes coloured by what they do in the scale: root, third, fifth, seventh. The colours were chosen to stay
  apart for colour-blind eyes, the root has its own shape, and the legend by the title names them all

### Playback & phrases
- Automated phrase playback with adjustable tempo (30–1300 BPM, one note per beat)
- 24 practice patterns:
  - Scale runs — full scale, snake, 1-2-3-2 motif
  - Intervals — thirds, fourths, sixths, four-note groups
  - Arpeggios — chord arpeggio, triads, sevenths, sweep, neo-classical
  - Technique — alternate picking, pedal tone, sequences, skip patterns
  - Metal — power chords, djent palm mutes, polyrhythms, breakdowns, tremolo, legato
- A phrase strip showing the notes about to be played, following along as they sound
- Phrases are fingered like a player would: they start at the nut, and only the fret being played lights up
  (or light the pitch everywhere, or every octave, if you prefer)
- Phrases are laid out on the neck you're looking at — they start at the lowest
  available tonic and never run past the top fret
- A metronome that clicks on every note, or every 2, 3 or 4 notes, and an optional four-click count-in
- Loop mode, swing feel, descending runs, 1–5 octave range

### Backing

![A blues over a 12-bar backing: the notes of A7 on the neck, rings growing where D7's will be, and the chart with its first bar lit](docs/backing.png)

- Chords to solo over, strummed, held or picked by a guitar with a bass under it, at 40–240 beats a minute
- 15 progressions that follow the key and scale, from four-chord songs to the 12-bar blues, or write your own
  chart of up to 16 bars
- The chord being played lights up on the neck, and rings grow where the next one's new notes will be
- For the seven-note scales, the blues (over seventh chords) and the five-note scales

### Instrument configuration
- 28 tuning presets: standard, drop, open, DADGAD, extended range, bass
- 1–12 strings, 1–36 frets
- Low string at top or bottom, and a left-handed (mirrored) neck
- 19 sounds, led by plucked-string guitars and basses (physically modelled, at
  real pitch): steel-string acoustic, nylon classical, clean and overdriven
  electric, palm-muted, fingerstyle and picked bass, plus keys, orchestral
  and synth voices
- Picking a tuning sets its string count, and bass tunings sit an octave below guitar
- Copy a link to the current key and scale, with the pattern or the backing's chart and its tempo
- One shared room reverb that every note rings into, with a Room setting
  (off / low / normal / high)

### Sound & visuals
- A true-to-life neck: rosewood board, inlays, wound strings drawn to gauge, frets that narrow towards the body
- Strings that vibrate from the fret being played, and a ring that closes in on the next note
- A stand view for a music stand or a phone on its side: the neck fills the screen, zooms in on the
  position you're practising, and the screen stays on
- Light and dark themes following the system setting
- Master volume with a one-click mute in the playback bar
- Note highlighting during playback, with an adjustable trail (100–4000 ms)
- Hide the scale highlighting entirely to test yourself against a blank neck
- Show the scale on the lowest string only, so each tone appears once
- Reduce animations (respects `prefers-reduced-motion` on first run)

### Keyboard shortcuts
- `Space` — play / pause
- `Escape` — stop
- `↑` / `↓` — tempo
- `←` / `→` — previous / next key
- `B` — play a phrase or the backing
- `F` — stand view
- `?` — help
- On the neck (Tab to it): arrows move between frets and strings, `Enter` plays
  the note, `Shift` + arrow moves and plays, `Home` / `End` jump to the open
  string / last fret

## Getting started

```bash
npm install
npm start
```

The app opens at [http://localhost:5173](http://localhost:5173).

### Building for production

```bash
npm run test:run   # run the test suite once
npm run build      # type-check and build
npm run preview    # serve the production build
```

## Usage

### Basic usage

The screen reads top to bottom: **what** you're looking at, **how** it's shown, and a bar at the bottom for **playing** it.

1. **Choose a key** from the row of twelve keys at the top
2. **Choose a scale** by clicking the title ("E Blues ▾")
3. **Click any fret** to hear that note — the root is amber and pick-shaped, the third blue, the fifth green, the seventh purple; hover anywhere else to see the note's name
4. **Press play** (or `Space`) in the bottom bar to hear the current pattern

Use **Labels** to switch the dots between note names, scale degrees, intervals and fingers.
Tuning, strings, frets and display options are under the settings button (top right).

### Playing patterns

1. Pick a **Pattern** in the bottom bar
2. Press play; the phrase strip above the controls shows what's coming and lights up each note as it sounds
3. Adjust octaves, tempo, **Descend** and **Swing** to taste
4. Turn on **Loop** to practice continuously
5. Set **Click** beside the tempo for a metronome, and **Count in** for four clicks before the phrase starts

On a phone, the chevron next to the pattern opens the rest of the playback controls.

### Chords and positions

- Pick a chord under **Chords**: its tones take the colours, counted from its own root, and the rest of the
  scale becomes hollow rings
- Pick a numbered **Position**: everything outside the box becomes hollow rings, the neck scrolls to it,
  and Play steps through it one fret at a time, lighting exactly the fret to play

### Soloing over a backing

1. Flip the switch in the bottom bar from **Phrase** to **Backing** (or press `B`)
2. Pick a **Progression**, or **Clear** the chart and tap the chords under the neck to write one
3. Press play: the neck shows the notes of each chord as it comes round. Land on one as the chord changes
4. Add a **Position** to stay in one box while the chords move
5. Copy the link to send the chart to somebody

### Practice tips

- Start with **Full scale** at 60–80 BPM, then use **Loop** and raise the tempo
- Playing sixteenths against a slow beat? 300 BPM with a **Click** every 4 notes is a metronome at 75
- Press `F` when the screen is on a music stand
- **Thirds** and **Fourths** train interval recognition
- **Lowest string only** shows each tone once, which makes the pattern along the neck obvious
- Turn off **Show the scale** (settings) to quiz yourself — played notes still flash
- Select a chord and switch to the **Chord arpeggio** pattern to hear it

## Development

### Available scripts

- `npm start` / `npm run dev` — dev server
- `npm run build` — type-check and build for production
- `npm run preview` — preview the production build
- `npm test` — tests in watch mode
- `npm run test:run` — tests once
- `npm run coverage` — coverage report
- `npm run lint` / `npm run lint:fix` — lint

### Technology stack

- React 19 with TypeScript
- Vite for build tooling
- Zustand for state management (persisted to localStorage)
- Tailwind CSS 4 for styling
- Radix UI for the accessible select
- Web Audio API for sound, Web Animations API for note flashes

See [AGENTS.md](AGENTS.md) for an architecture walkthrough.

## Design philosophy

- **Simplicity**: Each component has a single, clear responsibility
- **Architecture**: Logical and easy to understand code structure
- **Data Flow**: Clear, unidirectional state management
- **Code Quality**: TypeScript, tests, and best practices throughout

## History

This is a modern React rewrite of a [2015 CodePen](https://codepen.io/theted/pen/zrvaYP), rebuilt from the ground up to explore current best practices in React development, TypeScript, and modern web audio.

## License

ISC

## Author

Fredrik Sundberg <fredrik@sundbergmedia.com>
