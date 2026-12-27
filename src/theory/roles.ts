// The part a note plays: the four that make the harmony get a colour each, the
// rest of the scale stays pale. Counted from the key's tonic, or from the
// chord's root while a chord is being practised.

/** Root, third, fifth, seventh */
export type NoteRole = 1 | 3 | 5 | 7;

const numberOf = (name: string): number => (name === "R" ? 1 : Number(name.replace(/^[♭♯]+/, "")));

/**
 * The role of each note in a list of degree names (1, ♭3, 5 …, or a chord's R,
 * ♭3, 9 …); null for the rest. Where a scale has two notes on one degree (the
 * blues' ♭5 and 5, every pair in the chromatic scale), the natural one has the
 * role: the other is passing through.
 */
export const noteRoles = (names: readonly string[]): Array<NoteRole | null> =>
  names.map((name) => {
    const number = numberOf(name);
    if (number !== 1 && number !== 3 && number !== 5 && number !== 7) return null;
    return name !== String(number) && names.includes(String(number)) ? null : number;
  });
