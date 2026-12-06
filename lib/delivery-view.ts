import type { ReportV2 } from './report';
import type { AttemptMetric } from './progress';
import { showWord, wording } from './wording';

/**
 * What the delivery numbers mean, shared by the report page and the PDF: plain-language readings, the rows of the
 * "This time / Last time" table and the explanation of each measure.
 */
type Tone = 'good' | 'neutral' | 'attention';
export type DeliveryCard = {
  label: string;
  meaning: string;
  tone: Tone;
  detail: string;
  compare?: string;
};

/**
 * Delivery numbers led by what they mean in practice ("About your usual"), with the technical value underneath.
 * Thresholds are the ones the analysis uses to pick a focus (analysis/delivery.ts); voice variety is only ever judged
 * against the speaker's own recordings.
 */
export function deliveryCards(report: ReportV2, previous: AttemptMetric[] | null): DeliveryCard[] {
  const d = report.delivery;
  const b = d.baseline;
  const gaze = report.gaze && !report.gaze.reason ? report.gaze : null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const pace: DeliveryCard = b?.wpm
    ? d.wpm > 1.15 * b.wpm
      ? { label: 'Pace', meaning: 'Faster than usual', tone: 'attention', detail: '' }
      : d.wpm < 0.85 * b.wpm
        ? { label: 'Pace', meaning: 'Slower than usual', tone: 'neutral', detail: '' }
        : { label: 'Pace', meaning: 'Your usual pace', tone: 'good', detail: '' }
    : d.wpm >= 185
      ? { label: 'Pace', meaning: 'Fast', tone: 'attention', detail: '' }
      : d.wpm >= 170
        ? { label: 'Pace', meaning: 'On the quick side', tone: 'neutral', detail: '' }
        : d.wpm >= 110
          ? { label: 'Pace', meaning: 'Easy to follow', tone: 'good', detail: '' }
          : { label: 'Pace', meaning: 'Slow and deliberate', tone: 'neutral', detail: '' };
  pace.detail =
    `${d.wpm} words per minute` + (b?.wpm ? ` · usually about ${Math.round(b.wpm)}` : '');
  const fillers: DeliveryCard = {
    label: 'Filler words',
    ...(d.fillerCount === 0
      ? { meaning: 'No “um” or “uh”', tone: 'good' as const }
      : d.fillersPerMin < 3
        ? { meaning: 'A few, barely noticeable', tone: 'good' as const }
        : d.fillersPerMin < 6
          ? { meaning: 'Noticeable', tone: 'neutral' as const }
          : { meaning: 'Frequent', tone: 'attention' as const }),
    detail:
      `${plural(d.fillerCount, 'filler', 'fillers')} · ${d.fillersPerMin} a minute` +
      (b?.fillersPerMin != null ? ` · usually ${b.fillersPerMin}` : '') +
      (d.restartCount ? ` · ${plural(d.restartCount, 'restart', 'restarts')}` : ''),
  };
  // Voice variety is only judged against the speaker's own voice: the usual level once there is one, otherwise last time.
  const lastPitch = previous?.find((m) => m.label === 'Voice variety')?.previous ?? null;
  const ref = b?.pitchSd
    ? { value: b.pitchSd, usual: true }
    : lastPitch
      ? { value: lastPitch, usual: false }
      : null;
  const than = ref?.usual ? 'usual' : 'last time';
  const ratio = d.pitchSd != null && ref ? d.pitchSd / ref.value : null;
  const voice: DeliveryCard =
    d.pitchSd == null
      ? {
          label: 'Voice variety',
          meaning: 'Not measured',
          tone: 'neutral',
          detail: 'Not enough voiced speech to measure.',
        }
      : {
          label: 'Voice variety',
          ...(ratio == null
            ? { meaning: 'Your starting point', tone: 'neutral' as const }
            : ratio < 0.78
              ? { meaning: `Flatter than ${than}`, tone: 'attention' as const }
              : ratio > 1.15
                ? { meaning: `More expressive than ${than}`, tone: 'good' as const }
                : {
                    meaning: ref?.usual ? 'About your usual' : 'About the same as last time',
                    tone: 'good' as const,
                  }),
          detail:
            ratio == null
              ? `How much your voice rises and falls (${d.pitchSd.toFixed(1)} semitones). Later recordings are compared with this.`
              : `How much your voice rises and falls: ${d.pitchSd.toFixed(1)} semitones` +
                (ref?.usual ? `, usually ${ref.value.toFixed(1)}.` : '.'),
        };
  const pauses: DeliveryCard = {
    label: 'Pauses',
    ...(d.hesitationCount === 0
      ? { meaning: 'No pauses mid-sentence', tone: 'good' as const }
      : d.hesitationCount < 3
        ? {
            meaning: 'A few mid-sentence pauses',
            tone: 'neutral' as const,
          }
        : { meaning: 'Several pauses mid-sentence', tone: 'attention' as const }),
    detail: `${d.hesitationCount} inside a sentence · ${d.pauses.length} in total${d.pauses.length ? ` · longest ${d.longestPause.toFixed(1)} s` : ''}`,
  };
  const cards = [pace, fillers, voice, pauses];
  if (gaze) {
    const share = Math.round((1 - gaze.awayShare - gaze.downShare) * 100);
    cards.push({
      label: 'Eye contact',
      ...(share >= 80
        ? { meaning: 'Steady', tone: 'good' as const }
        : share >= 60
          ? { meaning: 'Mostly at the screen', tone: 'neutral' as const }
          : { meaning: 'Often looking away', tone: 'attention' as const }),
      detail: `${share}% looking at the screen · down ${Math.round(gaze.downShare * 100)}% · away ${Math.round(gaze.awayShare * 100)}%`,
    });
  }
  return cards;
}

type Row = {
  label: string;
  value: (r: ReportV2) => number | null;
  format: (v: number, r: ReportV2) => string;
  /** Plain-language reading of the value; delivery rows take it from deliveryCards. */
  meaning?: (v: number, r: ReportV2) => string;
  /** How a difference is written: "+0.6", "+8 pp", "+12 wpm". */
  diff: (d: number) => string;
  better: 'lower' | 'higher' | null;
  /** Smallest difference worth coloring, next to the 10% rule (word counts in short answers jump around). */
  minDiff?: number;
  /** True when the two attempts read the same even if the numbers differ (both "Varied"). */
  same?: (now: ReportV2, was: ReportV2) => boolean;
};
const signed = (d: number, digits = 0) => (d > 0 ? '+' : '−') + Math.abs(d).toFixed(digits);
const eyeShare = (r: ReportV2) =>
  r.gaze && !r.gaze.reason ? Math.round((1 - r.gaze.awayShare - r.gaze.downShare) * 100) : null;
const ROWS: Row[] = [
  {
    label: 'Pace',
    value: (r) => r.delivery.wpm,
    format: (v) => `${v} wpm`,
    diff: (d) => signed(d) + ' wpm',
    better: null,
  },
  {
    label: 'Filler words',
    value: (r) => r.delivery.fillersPerMin,
    format: (v) => `${v}/min`,
    diff: (d) => signed(d, 1),
    better: 'lower',
  },
  {
    label: 'Voice variety',
    value: (r) => r.delivery.pitchSd,
    format: (v) => `${v.toFixed(1)} st`,
    diff: (d) => signed(d, 1),
    better: 'higher',
  },
  {
    label: 'Pauses',
    value: (r) => r.delivery.hesitationCount,
    format: (v) => String(v),
    diff: (d) => signed(d),
    better: 'lower',
  },
  {
    label: 'Weak words',
    value: (r) => wording(r).weak.per100,
    format: (v) => `${v}/100 words`,
    meaning: (v, r) =>
      wording(r).weak.count === 0
        ? 'None'
        : v < 2
          ? 'A few, that’s fine'
          : v < 4
            ? 'Noticeable'
            : 'Frequent',
    diff: (d) => signed(d, 1),
    better: 'lower',
    minDiff: 0.5,
  },
  {
    label: 'Extra words',
    value: (r) => wording(r).extraPct,
    format: (v) => `${v}%`,
    meaning: (v) =>
      v < 5
        ? 'Tight and direct'
        : v < 10
          ? 'Mostly to the point'
          : v < 15
            ? 'Some wordiness'
            : 'Wordy',
    diff: (d) => signed(d) + ' pp',
    better: 'lower',
    minDiff: 3,
  },
  {
    label: 'Sentence starts',
    value: (r) => (wording(r).starts.sentences >= 4 ? wording(r).starts.pct : null),
    format: (v, r) =>
      wording(r).starts.repetitive ? `${v}% “${showWord(wording(r).starts.word!)}”` : 'Varied',
    meaning: (v, r) =>
      wording(r).starts.repetitive
        ? `${v}% of sentences start with “${showWord(wording(r).starts.word!)}”`
        : 'No opening word repeats much',
    diff: (d) => signed(d) + ' pp',
    better: 'lower',
    minDiff: 10,
    same: (a, b) => !wording(a).starts.repetitive && !wording(b).starts.repetitive,
  },
  {
    label: 'Eye contact',
    value: eyeShare,
    format: (v) => `${v}%`,
    diff: (d) => signed(d) + ' pp',
    better: 'higher',
  },
];

/** What each delivery measure is, in plain words, with the details the table leaves out. */
export function explainDelivery(r: ReportV2): [string, string][] {
  const d = r.delivery;
  const b = d.baseline;
  const out: [string, string][] = [
    [
      'Pace',
      `Words per minute over the whole answer, pauses included${d.wpmSpeaking ? ` (${d.wpmSpeaking} while actually speaking)` : ''}.` +
        (b?.wpm
          ? ` Your usual is about ${Math.round(b.wpm)}.`
          : ' There is no single right pace; easy to follow is the goal.'),
    ],
    [
      'Filler words',
      `“Um”, “uh” and similar sounds counted in the transcript: ${d.fillerCount} in total` +
        (d.fillerWords.length
          ? ` (${d.fillerWords.map((f) => `${f.word} ${f.count}`).join(', ')})`
          : '') +
        (d.restartCount
          ? `, plus ${d.restartCount} restarted ${d.restartCount === 1 ? 'phrase' : 'phrases'}.`
          : '.'),
    ],
    [
      'Voice variety',
      'How much your voice rises and falls, in semitones (st). A flatter voice is harder to listen to. It is only compared with your own recordings, never with other people.',
    ],
    [
      'Pauses',
      `Pauses of half a second or longer inside a sentence. Pauses between sentences are fine and not counted here. ${d.pauses.length} pauses in total${d.pauses.length ? `, the longest ${d.longestPause.toFixed(1)} s` : ''}.`,
    ],
  ];
  const w = wording(r);
  out.push(
    [
      'Weak words',
      `Words that soften what you say, like “just”, “actually”, “kind of” and “I think”. A few are natural; many make an answer sound unsure. ` +
        (w.weak.words.length
          ? `This time: ${w.weak.words.map((x) => `${showWord(x.word)} ${x.count}`).join(', ')}.`
          : 'None this time.'),
    ],
    [
      'Extra words',
      'The share of words that add nothing: filler words, weak words and phrases you restarted. Lower is more concise.',
    ],
    [
      'Sentence starts',
      w.starts.sentences >= 4
        ? `How often your sentences open with the same word. ${w.starts.count} of your ${w.starts.sentences} sentences start with “${showWord(w.starts.word ?? '')}”.${w.starts.repetitive ? ' Varying the openings makes an answer easier to listen to.' : ''}`
        : 'How often your sentences open with the same word. Measured once an answer has four sentences or more.',
    ],
  );
  if (r.gaze && !r.gaze.reason)
    out.push([
      'Eye contact',
      `Share of the time you looked at the screen, estimated on your device. You looked down ${Math.round(r.gaze.downShare * 100)}% and away ${Math.round(r.gaze.awayShare * 100)}% of the time.`,
    ]);
  return out;
}

export type DeliveryRow = {
  label: string;
  now: string;
  meaning: string | null;
  was: string;
  change: string;
  /** '' (no meaningful change), 'better' or 'worse' */
  tone: '' | 'better' | 'worse';
};

/** The delivery table: this time (and what it means), last time and the change. */
export function deliveryRows(
  report: ReportV2,
  previousReport: ReportV2 | null,
  metrics: AttemptMetric[] | null,
): DeliveryRow[] {
  const cards = deliveryCards(report, metrics);
  return ROWS.filter(
    (r) => r.value(report) != null || (previousReport && r.value(previousReport) != null),
  ).map((r) => {
    const now = r.value(report);
    const was = previousReport ? r.value(previousReport) : null;
    const meaning =
      now == null
        ? null
        : r.meaning
          ? r.meaning(now, report)
          : (cards.find((c) => c.label === r.label)?.meaning ?? null);
    let change = '—';
    let tone: DeliveryRow['tone'] = '';
    if (now != null && was != null && !(previousReport && r.same?.(report, previousReport))) {
      const d = Math.round((now - was) * 10) / 10;
      // under 10% reads as no change: one recording to the next varies that much on its own
      const small =
        Math.abs(d) < 0.1 * Math.max(Math.abs(now), Math.abs(was)) ||
        Math.abs(d) < (r.minDiff ?? 0);
      if (d !== 0) {
        change = r.diff(d);
        tone =
          small || !r.better ? '' : (r.better === 'lower' ? d < 0 : d > 0) ? 'better' : 'worse';
      }
    }
    return {
      label: r.label,
      now: now == null ? '—' : r.format(now, report),
      meaning,
      was: was == null || !previousReport ? '—' : r.format(was, previousReport),
      change,
      tone,
    };
  });
}
