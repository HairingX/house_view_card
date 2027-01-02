/**
 * Where a word may be broken: where its writer marked it, else by rule.
 *
 * @packageDocumentation
 */

/** An invisible mark where a word may be broken; the browser draws a hyphen where it breaks one. */
export const SOFT = "\u00ad";

/** The fewest letters a rule leaves on a line. */
const LEAST = 3;

const VOWEL = "aeiouyæøåäöüé";
/** The consonants between two vowels, the whole word being letters. */
const BETWEEN = new RegExp(`(?:(?![${VOWEL}])\\p{L})+`, "giu");

/** What begins a syllable with more than one consonant, at the end of those between two vowels. */
const BEGINS = /(?:[bfgkp]l|[bcdfgkptv]r|ch|[cpstw]h|thr|qu?)$/;
const BEGINS_NORDIC =
  /(?:s[klmnptv]|s[kpt]r|spl|skv|[bfghkst]j|kn|[hk]v|[bfgkp]l|[bcdfgkptv]r|ch)$/;
/** The languages that join words into one, and begin syllables with an s and more. */
const NORDIC = /^(?:da|nb|nn|no|sv)\b/;

/** Where the syllable begins among the consonants before it; null where a rule cannot tell. */
function begins(run: string, next: string, before: string, nordic: boolean): number | null {
  const last = run.length - 1;
  // "styr-ing" keeps its stem: "luk-ning", "vis-ning", "dag-lig"
  if (/[ks]n$/.test(run) && next.startsWith("ing")) return last;
  if (run.endsWith("gl") && next.startsWith("ig")) return last;
  const at = (nordic ? BEGINS_NORDIC : BEGINS).exec(run)?.index ?? last;
  // after a consonant the s may end a word as well as begin one: "drifts-tid", "gulv-styring"
  const s = nordic ? at : at - 1;
  if (s > 0 && run[s] === "s" && run.length - s > 1) return run[s - 1] === "s" ? s : null;
  // and "op" is a word of its own: "sol-op-ladning"
  if (nordic && run === "pl" && before.endsWith("o")) return null;
  // so may a d: "vand-rør", "jord-drift"
  if (nordic && at > 0 && run.endsWith("dr")) return run[at - 1] === "d" ? at : null;
  return at;
}

const mark = (word: string, at: readonly number[]): string =>
  [...at].reverse().reduce((s, i) => s.slice(0, i) + SOFT + s.slice(i), word);

const inside =
  (word: string) =>
  (i: number): boolean =>
    i >= LEAST && i <= word.length - LEAST;

/** The places marked in words by their writers, by the word in small letters. */
const marked = new Map<string, readonly number[]>();

/**
 * A text without the marks written in it. Where they stood is kept for {@link bySyllable}, so that
 * the text can be compared, copied and read aloud as any other.
 */
export function unmarked(text: string): string {
  if (!text.includes(SOFT)) return text;
  for (const [word] of text.matchAll(/[\p{L}\u00ad]+/gu)) {
    const parts = word.split(SOFT).filter(Boolean);
    if (parts.length < 2) continue;
    let i = 0;
    marked.set(
      parts.join("").toLowerCase(),
      parts.slice(0, -1).map((p) => (i += p.length)),
    );
  }
  return text.replaceAll(SOFT, "");
}

/** A word with a mark where its writer put one; the word itself where none did. */
export function asMarked(word: string): string {
  return mark(word, marked.get(word.toLowerCase()) ?? []);
}

/**
 * A word with a mark before each syllable that begins with a consonant, and where its writer put
 * one. Where two words may be joined, and a rule cannot tell where, there is none.
 *
 * @param lang - The language's code.
 */
export function bySyllable(word: string, lang: string): string {
  const low = word.toLowerCase();
  const known = marked.get(low) ?? [];
  let edge = 0;
  const at = [...known, word.length].flatMap((end) => {
    const from = edge;
    edge = end;
    const part = low.slice(from, end);
    return [...part.matchAll(BETWEEN)].flatMap((m) => {
      const next = part.slice(m.index + m[0].length);
      const i =
        m.index && next ? begins(m[0], next, part.slice(0, m.index), NORDIC.test(lang)) : null;
      return i !== null && inside(part)(m.index + i) ? [from + m.index + i] : [];
    });
  });
  return mark(
    word,
    [...known, ...at].sort((a, b) => a - b),
  );
}

/** A word with a mark between all its letters, three from either end and on. */
export function byLetter(word: string): string {
  return mark(word, Array.from(word, (_, i) => i).filter(inside(word)));
}
