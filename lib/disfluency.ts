import type { Pause, Word } from './report';

/**
 * Restarts: a phrase the speaker started and then said again or corrected ("when I, when I started", "in the, in
 * college"). Found by rule on the verbatim transcript, so they work on older reports too. The rule is conservative:
 *  - an exact repetition of 1 to 3 words right after itself ("to, to", "I'll, I'll", "when I, when I");
 *  - a restart: 2 or 3 words that stop on a word that cannot end a phrase ("the", "to", "I"), then a comma, filler or
 *    short pause, then the same first word again ("in the, in college"). "for example, for the team" does not count.
 * Repetitions used for emphasis ("very, very") and grammatical doubles without a break ("had had") are left out, and so
 * are restarts that begin with a different word ("I was going to, my plan was"), which a rule cannot tell from a normal sentence.
 */
const norm = (w: string) =>
  w
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']/gu, '')
    .replace(/’/g, "'");
const EMPHASIS = new Set(
  'very really so no yes yeah yep okay ok bye ha haha much many more far long too'.split(' '),
);
const GRAMMATICAL_DOUBLE = new Set(['had', 'that']);
/** Words a phrase cannot end on: a fragment stopping here was cut off. */
const OPEN_ENDED = new Set(
  `a an the to of in on at for from with about into by over my our your their his her its i we you he she they it and but
or so because that this these those is are was were be been have has had will would could should can do did am i'm i'll
i'd i've we're we'll we've you're they're it's there`.split(/\s+/),
);

/** Index ranges [first, last] (inclusive, in `words`) of the abandoned part of each restart. */
export function findRestarts(
  words: Pick<Word, 'w' | 't0' | 't1' | 'filler'>[],
): [number, number][] {
  const lex = words.map((w, i) => ({ i, t: norm(w.w), w })).filter((x) => !x.w.filler && x.t);
  // a break after lexical position p: punctuation on the word, a filler before the next word, or a short silence
  const breakAfter = (p: number) => {
    if (p + 1 >= lex.length) return false;
    const a = lex[p],
      b = lex[p + 1];
    return /[,;:.?!…-]$/.test(a.w.w.trim()) || b.i - a.i > 1 || b.w.t0 - a.w.t1 >= 0.25;
  };
  const out: [number, number][] = [];
  let p = 0;
  while (p < lex.length) {
    let found = 0;
    for (const k of [3, 2, 1]) {
      if (p + 2 * k > lex.length) continue;
      const frag = lex.slice(p, p + k).map((x) => x.t);
      const next = lex.slice(p + k, p + 2 * k).map((x) => x.t);
      const exact = frag.every((t, j) => t === next[j]);
      if (exact) {
        if (k === 1 && EMPHASIS.has(frag[0])) continue;
        if (k === 1 && GRAMMATICAL_DOUBLE.has(frag[0]) && !breakAfter(p)) continue;
        found = k;
        break;
      }
      // (when the next word repeats the fragment's LAST word, it is a one-word repetition found further on)
      if (
        k >= 2 &&
        next[0] === frag[0] &&
        next[0] !== frag[k - 1] &&
        OPEN_ENDED.has(frag[k - 1]) &&
        breakAfter(p + k - 1)
      ) {
        found = k;
        break;
      }
    }
    if (found) {
      out.push([lex[p].i, lex[p + found - 1].i]);
      p += found;
    } else p += 1;
  }
  return out;
}

/** The word right before a pause: the last word that ends no later than 0.3 s after the pause starts (-1 if none). */
export function wordBeforePause(words: Pick<Word, 't1'>[], start: number) {
  let idx = -1;
  for (let k = 0; k < words.length; k++) if (words[k].t1 <= start + 0.3) idx = k;
  return idx;
}

/** Words around a pause, for showing where in the sentence it fell. */
export function pauseContext(words: Word[], pause: Pick<Pause, 'start'>, span = 5) {
  const idx = wordBeforePause(words, pause.start);
  const from = Math.max(0, idx - span + 1);
  const to = Math.min(words.length, idx + 1 + span);
  return {
    before: idx >= 0 ? words.slice(from, idx + 1) : [],
    after: words.slice(idx + 1, to),
    cutBefore: from > 0,
    cutAfter: to < words.length,
  };
}
