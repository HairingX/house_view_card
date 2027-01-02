/**
 * Where a word may be broken, for a browser that has no dictionary of its language.
 *
 * @packageDocumentation
 */

/** An invisible mark where a word may be broken; the browser draws a hyphen where it breaks one. */
export const SOFT = "\u00ad";

/** The fewest letters left on a line. */
const LEAST = 3;

// a consonant before a vowel begins a syllable, where a vowel came before it; a pair that is one
// sound is kept whole
const SYLLABLE =
  /(?<=[aeiouyæøåäöüé]\p{L}*)(?:[cpst]h|[^\Waeiouyæøåäöüé\d_])(?=[aeiouyæøåäöüé])/giu;

const mark = (word: string, at: readonly number[]): string =>
  [...at]
    .filter((i) => i >= LEAST && i <= word.length - LEAST)
    .reverse()
    .reduce((s, i) => s.slice(0, i) + SOFT + s.slice(i), word);

/** A word with a mark before each syllable that begins with a consonant. */
export function bySyllable(word: string): string {
  return mark(
    word,
    [...word.matchAll(SYLLABLE)].map((m) => m.index),
  );
}

/** A word with a mark between all its letters, three from either end and on. */
export function byLetter(word: string): string {
  return mark(
    word,
    Array.from(word, (_, i) => i),
  );
}
