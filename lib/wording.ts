import type { ReportV2, Word } from './report';
import { findRestarts } from './disfluency';

/**
 * Word-choice measures read from the transcript (no audio needed, so they also work on older reports):
 * weak words that soften a point, the share of words that add nothing (fillers, weak words, restarted phrases) and
 * how often sentences open with the same word.
 */

/** Softeners and hedges. Context matters ("I think" can be fine), so these are shown as a count, never as errors. */
const WEAK_SINGLE = new Set([
  'just',
  'actually',
  'basically',
  'really',
  'literally',
  'honestly',
  'maybe',
  'probably',
  'totally',
]);
const WEAK_PAIRS = new Set(['kind of', 'sort of', 'i think', 'i guess', 'i mean', 'you know']);

const norm = (w: string) =>
  w
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z']/g, '');

export type Wording = {
  wordCount: number;
  weak: {
    count: number;
    per100: number;
    words: { word: string; count: number }[];
    idx: Set<number>;
  };
  /** Share (0–100) of words that are fillers, weak words or part of a restarted phrase. */
  extraPct: number;
  starts: {
    sentences: number;
    /** The most common first word and the share (0–100) of sentences that open with it. */
    word: string | null;
    count: number;
    pct: number;
    /** Three or more sentences and at least 30% of them open with the same word. */
    repetitive: boolean;
    idx: Set<number>;
  };
};

export function restartIndexes(report: ReportV2): Set<number> {
  const out = new Set<number>();
  if (report.delivery.restartCount !== undefined)
    report.words.forEach((w, i) => w.restart && out.add(i));
  else for (const [a, b] of findRestarts(report.words)) for (let k = a; k <= b; k++) out.add(k);
  return out;
}

const cache = new WeakMap<ReportV2, Wording>();

export function wording(report: ReportV2): Wording {
  const hit = cache.get(report);
  if (hit) return hit;
  const words: Word[] = report.words;
  const n = words.map((w) => norm(w.w));
  const real = words.filter((w, i) => n[i]).length;
  const weakIdx = new Set<number>();
  const weakCounts = new Map<string, number>();
  for (let i = 0; i < words.length; i++) {
    if (!n[i] || words[i].filler || weakIdx.has(i)) continue;
    const pair = i + 1 < words.length ? n[i] + ' ' + n[i + 1] : '';
    if (pair && WEAK_PAIRS.has(pair) && !words[i + 1].filler) {
      weakIdx.add(i).add(i + 1);
      weakCounts.set(pair, (weakCounts.get(pair) ?? 0) + 1);
      i++;
    } else if (WEAK_SINGLE.has(n[i])) {
      weakIdx.add(i);
      weakCounts.set(n[i], (weakCounts.get(n[i]) ?? 0) + 1);
    }
  }
  const weakCount = [...weakCounts.values()].reduce((a, b) => a + b, 0);
  const restarts = restartIndexes(report);
  let extra = 0;
  words.forEach((w, i) => {
    if (n[i] && (w.filler || weakIdx.has(i) || restarts.has(i))) extra++;
  });
  // sentences end at . ? or !; the first word that isn't a filler opens the sentence
  const firsts: number[] = [];
  let start = true;
  words.forEach((w, i) => {
    if (start && n[i] && !w.filler) {
      firsts.push(i);
      start = false;
    }
    if (/[.?!]["”']?$/.test(w.w)) start = true;
  });
  const byWord = new Map<string, number[]>();
  for (const i of firsts) byWord.set(n[i], [...(byWord.get(n[i]) ?? []), i]);
  const top = [...byWord.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const pct = top && firsts.length ? Math.round((top[1].length / firsts.length) * 100) : 0;
  const repetitive = !!top && firsts.length >= 4 && top[1].length >= 3 && pct >= 30;
  const result: Wording = {
    wordCount: real,
    weak: {
      count: weakCount,
      per100: real ? Math.round((weakCount / real) * 1000) / 10 : 0,
      words: [...weakCounts.entries()]
        .map(([word, count]) => ({ word, count }))
        .sort((a, b) => b.count - a.count),
      idx: weakIdx,
    },
    extraPct: real ? Math.round((extra / real) * 100) : 0,
    starts: {
      sentences: firsts.length,
      word: top ? top[0] : null,
      count: top ? top[1].length : 0,
      pct,
      repetitive,
      idx: repetitive ? new Set(top![1]) : new Set(),
    },
  };
  cache.set(report, result);
  return result;
}

/** "I" stays capitalized when shown as a word. */
export const showWord = (w: string) => (w === 'i' ? 'I' : w.replace(/^i'/, "I'"));
