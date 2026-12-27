import { getAudioContext } from "./context";
import { synthesizeSound } from "./synthesis";
import type { SoundConfig } from "./presets";

/** A wood block: a knock with a little pitch and no tail */
const CLICK: SoundConfig = {
  layers: [
    { frequency: 1, type: "sine", gain: 0.8 },
    { frequency: 2.76, type: "sine", gain: 0.3 },
  ],
  masterEnvelope: { attack: 0.001, attackLevel: 0.7, decay: 0.045, sustain: 0.001, release: 0.02 },
};

const ACCENT_HZ = 1760;
const BEAT_HZ = 1175;

// Voices are kept by pitch, and a new one ends the last on its pitch. Clicks
// take turns on a few "pitches" no string reaches, so they never cut a note
// short, and a whole count-in can wait in line and still be cancelled.
const CLICK_VOICES = 8;
const FIRST_CLICK_VOICE = -10_000;
let turn = 0;

/** A metronome click at `atTime` on the audio clock, higher when accented */
export const playClickAt = (atTime: number, accent: boolean): void => {
  turn = (turn + 1) % CLICK_VOICES;
  synthesizeSound(getAudioContext(), FIRST_CLICK_VOICE - turn, accent ? ACCENT_HZ : BEAT_HZ, atTime, 0.06, CLICK, "click");
};
