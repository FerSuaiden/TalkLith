import type { AudioFeatures } from './audio-features';
import type { Baseline, Coach, Delivery, ExplainFeedback, Focus, GazeSummary, Moment, Pause, Word } from '@/lib/report';
import { findRestarts, pauseContext, wordBeforePause } from '@/lib/disfluency';

/**
 * Delivery measurements and feedback rules. Every threshold is relative to the speaker (their own recording or
 * their baseline) unless noted; research/REPORT.md documents the validation behind each one.
 */

const STARTERS = new Set(
  `and but or so because where which that who whom whose when while if then i we you he she they it this these those
there as after before since although though now also yeah well okay ok right um uh what how why my our`.split(/\s+/),
);
const FUNCTION_WORDS = new Set(
  `a an the to of in on at for from with about into over by my our your their his her its is are was were be been being
have has had will would could should can do does did very really`.split(/\s+/),
);
const clean = (w: string) => w.toLowerCase().replace(/[^\w'-]/g, '');

/** A silent pause is a hesitation when it splits a phrase (rule v2, validated on read and real speech). */
export function isHesitation(prev: string, next: string) {
  if (!prev) return false;
  const last = prev.slice(-1);
  if ('.?!'.includes(last)) return false;
  if (STARTERS.has(clean(next))) return false;
  if (',;:'.includes(last)) return FUNCTION_WORDS.has(clean(prev));
  return true;
}

/**
 * A recording counts as flatter than usual below 78% of the speaker's median pitch variation. On real laptop recordings
 * a deliberately monotone reading measured 74% of the natural one, while normal attempts ranged 84-107%.
 */
export const VOICE_FLAT_RATIO = 0.78;
/** Fewer pauses (0.5 s or longer) than this per minute counts as speaking without room to breathe. */
export const FEW_PAUSES_PER_MIN = 4;

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
export const median = (v: number[]) => {
  const s = v.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
export const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function measureDelivery(f: AudioFeatures, baseline: Baseline | null): { delivery: Delivery; words: Word[] } {
  // Whisper splits some tokens ("one -on -one", "$200 ,000", "e -commerce"): glue continuation pieces to the previous word
  const words: Word[] = [];
  for (const { w, t0, t1, filler } of f.words) {
    const prev = words[words.length - 1];
    if (prev && !prev.filler && /^[-,.'’%]/.test(w) && !/^[,.]$/.test(w) && t0 - prev.t1 < 0.3) {
      prev.w += w;
      prev.t1 = t1;
    } else words.push({ w, t0, t1, filler });
  }
  const restarts = findRestarts(words);
  for (const [a, b] of restarts) for (let k = a; k <= b; k++) words[k].restart = true;
  const lexical = words.filter((w) => !w.filler);
  const fillers = words.filter((w) => w.filler);
  const speechSeconds = f.speech.reduce((a, [s, e]) => a + (e - s), 0);
  const pauses: Pause[] = [];
  for (let i = 0; i + 1 < f.speech.length; i++) {
    const start = f.speech[i][1];
    const duration = f.speech[i + 1][0] - start;
    if (duration < 0.5) continue;
    const idx = wordBeforePause(words, start);
    const after = idx >= 0 ? words[idx].w : '';
    const before = idx + 1 < words.length ? words[idx + 1].w : '';
    pauses.push({ start: round(start, 2), duration: round(duration, 2), hesitation: isHesitation(after, before), after, before });
  }
  const counts = new Map<string, number>();
  for (const w of fillers) {
    const k = clean(w.w).replace(/(.)\1+/g, '$1') || w.w;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const windows = (f.pitch?.windows ?? []).map((pw) => {
    const n = lexical.filter((w) => w.t0 >= pw.t0 && w.t0 < pw.t1).length;
    const sp = f.speech.reduce((a, [s, e]) => a + Math.max(0, Math.min(e, pw.t1) - Math.max(s, pw.t0)), 0);
    return { start: pw.t0, end: pw.t1, wpmSpeaking: sp > 3 ? Math.round((n / sp) * 60) : null, pitchSd: pw.sd };
  });
  const minutes = f.duration / 60;
  const delivery: Delivery = {
    duration: round(f.duration, 2),
    speechSeconds: round(speechSeconds, 1),
    timeToFirstWord: words.length ? round(words[0].t0, 1) : null,
    wordCount: lexical.length,
    wpm: Math.round(lexical.length / minutes),
    wpmSpeaking: speechSeconds > 3 ? Math.round((lexical.length / speechSeconds) * 60) : null,
    fillerCount: fillers.length,
    fillersPerMin: round(fillers.length / minutes, 1),
    fillerWords: [...counts].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count),
    restartCount: restarts.length,
    pauses,
    hesitationCount: pauses.filter((p) => p.hesitation).length,
    longestPause: pauses.length ? Math.max(...pauses.map((p) => p.duration)) : 0,
    pitchSd: f.pitch?.sd_st ?? null,
    pitchRange: f.pitch?.range_st ?? null,
    windows,
    baseline,
    method:
      'Verbatim Whisper transcript with filled pauses kept; restarts are words said again right away or a phrase cut off and ' +
      'started over ("in the, in college"), found by rule on that transcript; voice activity from Silero VAD (pauses of 0.5 s or more); ' +
      'pitch variation is the standard deviation of your voice pitch in semitones around your own median, so it does not ' +
      'depend on how high or low your voice is. Comparisons use your own previous recordings, not a universal norm.',
  };
  return { delivery, words };
}

/** Median of the user's recent analyses (any exercise), so feedback compares the speaker with themself. */
export function computeBaseline(previous: Delivery[]): Baseline | null {
  if (previous.length < 2) return null;
  const pick = (k: 'pitchSd' | 'wpm' | 'fillersPerMin') => {
    const m = median(previous.map((d) => d[k] as number).filter((v) => v != null));
    return m == null ? null : round(m, 2);
  };
  return { sessions: previous.length, pitchSd: pick('pitchSd'), wpm: pick('wpm'), fillersPerMin: pick('fillersPerMin') };
}

export function findMoments(d: Delivery, words: Word[], gaze: GazeSummary | null): Moment[] {
  const out: (Moment & { severity: number })[] = [];
  // densest filler stretches: 10 s windows with >= 4 fillers, non-overlapping
  const ft = words.filter((w) => w.filler).map((w) => w.t0);
  const dense = ft.map((s) => ({ s, n: ft.filter((x) => x >= s && x < s + 10).length })).sort((a, b) => b.n - a.n);
  const taken: number[] = [];
  for (const { s, n } of dense) {
    if (n < 4 || taken.some((t) => Math.abs(t - s) < 10)) continue;
    taken.push(s);
    out.push({ start: s, end: s + 10, kind: 'filler_cluster', title: `${n} filler words in 10 seconds`, detail: 'Listen to this stretch: a silent breath in place of each "um" sounds more confident.', severity: n });
  }
  // at most one hesitation pause (the longest), since the rule is conservative but not perfect
  const hes = d.pauses.filter((p) => p.hesitation && p.duration >= 0.6).sort((a, b) => b.duration - a.duration)[0];
  if (hes) {
    const c = pauseContext(words, hes, 4);
    const quote = `${c.cutBefore ? '…' : ''}${c.before.map((w) => w.w).join(' ')} ⏸ ${c.after.map((w) => w.w).join(' ')}${c.cutAfter ? '…' : ''}`;
    const where = c.before.length ? `You paused here before finishing the thought: "${quote}".` : `You paused after "${hes.after}" before finishing the thought.`;
    out.push({ start: Math.max(0, hes.start - 2), end: hes.start + hes.duration + 1, kind: 'hesitation_pause', title: `${hes.duration.toFixed(1)} s pause in the middle of a sentence`, detail: `${where} Pauses land better between sentences.`, severity: 2 + hes.duration });
  }
  const rates = d.windows.map((w) => w.wpmSpeaking).filter((v): v is number => v != null);
  const medRate = median(rates);
  if (medRate && rates.length >= 3) {
    const fast = d.windows.filter((w) => w.wpmSpeaking && w.wpmSpeaking > 1.25 * medRate).sort((a, b) => b.wpmSpeaking! - a.wpmSpeaking!)[0];
    if (fast)
      out.push({ start: fast.start, end: fast.end, kind: 'rushing', title: 'You sped up here', detail: `About ${fast.wpmSpeaking} words per minute while speaking, versus ${Math.round(medRate)} in the rest of your answer.`, severity: 2.5 });
  }
  const flatVsBaseline = d.baseline?.pitchSd && d.pitchSd != null && d.pitchSd < VOICE_FLAT_RATIO * d.baseline.pitchSd;
  const sds = d.windows.map((w) => w.pitchSd).filter((v): v is number => v != null);
  const medSd = median(sds);
  const flattest = d.windows.filter((w) => w.pitchSd != null).sort((a, b) => a.pitchSd! - b.pitchSd!)[0];
  if (flatVsBaseline && flattest)
    out.push({ start: flattest.start, end: flattest.end, kind: 'flat_voice', title: 'Your voice was flatter than usual', detail: `Pitch variation ${d.pitchSd!.toFixed(1)} semitones, versus about ${d.baseline!.pitchSd!.toFixed(1)} in your recent recordings.`, severity: 3 });
  else if (medSd && sds.length >= 4 && flattest && flattest.pitchSd! < 0.6 * medSd)
    out.push({ start: flattest.start, end: flattest.end, kind: 'flat_voice', title: 'Your voice went flat here', detail: `Pitch variation dropped to ${flattest.pitchSd!.toFixed(1)} semitones, versus ${medSd.toFixed(1)} in the rest of your answer.`, severity: 2.4 });
  for (const i of gaze?.intervals ?? []) {
    const len = i.end - i.start;
    if (len < 1.5) continue;
    out.push(
      i.kind === 'down'
        ? { start: i.start, end: i.end, kind: 'reading_notes', title: `Looked down for ${len.toFixed(0)} s`, detail: 'It looks like reading notes. Keep notes to a few keywords placed right below the camera.', severity: 1.5 + len }
        : { start: i.start, end: i.end, kind: 'looked_away', title: `Looked away for ${len.toFixed(0)} s`, detail: 'Brief glances while thinking are natural; longer ones read as disengaged on video.', severity: 1 + len },
    );
  }
  // keep variety: at most 2 of a kind, then top 3 by severity, in time order
  const kept: typeof out = [];
  for (const m of out.sort((a, b) => b.severity - a.severity)) if (kept.filter((k) => k.kind === m.kind).length < 2 && kept.length < 3) kept.push(m);
  return kept
    .sort((a, b) => a.start - b.start)
    .map((m) => ({ start: round(m.start, 1), end: round(Math.min(m.end, d.duration), 1), kind: m.kind, title: m.title, detail: m.detail }));
}

const HIGH_PRIORITY_CHECKS = new Set(['answers_question', 'answers_prompt', 'specific_example', 'genuine_reflection', 'constructive_tone', 'personal_ownership', 'result_stated', 'clear_main_point']);

export const DELIVERY_FOCUS: Record<string, { title: string; why: string; drill: string }> = {
  fillers: {
    title: 'Replace filler words with short pauses',
    why: 'Frequent "um" and "uh" make an answer sound less prepared and less certain to listeners.',
    drill: 'Answer again. Each time you feel an "um" coming, close your mouth and take a silent breath instead. A one-second pause sounds deliberate.',
  },
  eye_contact: {
    title: 'Keep your eyes on the camera',
    why: 'On video, looking down or away for several seconds reads as reading or disengaged.',
    drill: 'Put three keywords on a sticky note right below your camera and answer again, glancing only at the note.',
  },
  pace: {
    title: 'Slow down and let sentences land',
    why: 'Rushing with no pauses makes it harder for the interviewer to follow your key points.',
    drill: 'Answer again and take a full breath after every sentence. Aim for at least one clear pause every two sentences.',
  },
  vocal_variety: {
    title: 'Bring back the melody in your voice',
    why: 'A flat voice makes even strong content sound less engaged. People rarely notice it in themselves.',
    drill: 'Pick the three most important words in your answer (a number, a result, a name) and stress them as you answer again.',
  },
  pause_more: {
    title: 'Give your key points room to land',
    why: 'Speakers audiences rate highly pause about 9 times a minute; long stretches without a breath make it hard to follow.',
    drill: 'Answer again and stop for a full second after each key point, especially after a number or a result.',
  },
  pausing: {
    title: 'Pause between ideas, not inside them',
    why: 'Pauses in the middle of a sentence sound like searching for words; pauses between sentences sound confident.',
    drill: 'Answer again in short sentences. Finish each sentence, then pause.',
  },
};

/** The content side of the focus decision, from either feedback type. `high` marks gaps that outrank delivery. */
export type ContentFix = { key: string; title: string; why: string; drill: string; high: boolean };

export function coachFix(content: Coach | null): ContentFix | null {
  if (!content) return null;
  const t = content.topFix;
  // a fix only outranks delivery when its check actually failed (on strong answers the model may still pick one)
  const failed = (id: string) => content.checks.some((k) => k.check === id && k.status === 'fail');
  if (t.check !== 'polish' && HIGH_PRIORITY_CHECKS.has(t.check) && failed(t.check)) return { key: t.check, title: t.title, why: t.whyItMatters, drill: t.drill, high: true };
  // the model's fix did not target a failed high-priority check: build the focus from that check instead
  const missed = content.checks.find((k) => k.status === 'fail' && HIGH_PRIORITY_CHECKS.has(k.check) && k.check !== t.check);
  if (missed) return { key: missed.check, title: missed.label, why: missed.note, drill: `Answer again and focus only on this: ${missed.label.toLowerCase()}.`, high: true };
  // a fix on a "could be stronger" check keeps its check (so the next attempt can tell whether it improved), but never
  // outranks a clear delivery issue
  const partial = content.checks.some((k) => k.check === t.check && k.status === 'partial');
  return { key: failed(t.check) || partial ? t.check : 'polish', title: t.title, why: t.whyItMatters, drill: t.drill, high: false };
}

const EXPLAIN_HIGH = new Set(['accuracy', 'main_idea', 'coverage']);
export function explainFix(e: ExplainFeedback | null): ContentFix | null {
  if (!e) return null;
  const t = e.topFix;
  return { key: 'explain_' + t.check, title: t.title, why: t.whyItMatters, drill: t.drill, high: EXPLAIN_HIGH.has(t.check) };
}

/** One focus for the next attempt: important content gaps first, then the clearest delivery issue, then polish. */
export function chooseFocus(fix: ContentFix | null, d: Delivery, gaze: GazeSummary | null): Focus {
  const asFocus = (f: ContentFix): Focus => ({ source: 'content', key: f.key, title: f.title, why: f.why, drill: f.drill, metric: null });
  if (fix?.high) return asFocus(fix);
  const offCamera = gaze && !gaze.reason ? gaze.awayShare + gaze.downShare : 0;
  const pausesPerMin = d.pauses.length / (d.duration / 60);
  const candidates: { key: keyof typeof DELIVERY_FOCUS; metric: Focus['metric']; hit: boolean }[] = [
    { key: 'fillers', metric: { name: 'fillersPerMin', value: d.fillersPerMin, unit: 'per minute' }, hit: d.fillersPerMin >= 6 || (!!d.baseline?.fillersPerMin && d.fillersPerMin >= 4 && d.fillersPerMin > 1.5 * d.baseline.fillersPerMin) },
    { key: 'eye_contact', metric: { name: 'eyeContactShare', value: Math.round((1 - offCamera) * 100), unit: '% of the time' }, hit: offCamera >= 0.25 },
    { key: 'pace', metric: { name: 'wpm', value: d.wpm, unit: 'words per minute' }, hit: d.baseline?.wpm ? d.wpm > 1.15 * d.baseline.wpm && pausesPerMin < 2 : d.wpm >= 185 && pausesPerMin < 1 },
    { key: 'vocal_variety', metric: { name: 'pitchSd', value: d.pitchSd ?? 0, unit: 'semitones' }, hit: !!(d.baseline?.pitchSd && d.pitchSd != null && d.pitchSd < VOICE_FLAT_RATIO * d.baseline.pitchSd) },
    { key: 'pausing', metric: { name: 'hesitationCount', value: d.hesitationCount, unit: 'mid-sentence pauses' }, hit: d.hesitationCount >= 3 },
    // TED openings (research/REPORT.md): best-rated talks ~9-10 pauses/min, worst-rated 2-6; fewer than 4 a minute is a clear signal
    { key: 'pause_more', metric: { name: 'pausesPerMin', value: Math.round(pausesPerMin * 10) / 10, unit: 'pauses per minute' }, hit: d.duration >= 40 && pausesPerMin < FEW_PAUSES_PER_MIN },
  ];
  const hit = candidates.find((x) => x.hit);
  if (hit) return { source: 'delivery', key: hit.key, ...DELIVERY_FOCUS[hit.key], metric: hit.metric };
  if (fix) return { ...asFocus(fix), key: fix.key.endsWith('polish') ? 'polish' : fix.key };
  return { source: 'delivery', key: 'polish', title: 'Keep this delivery and practice again', why: 'No clear delivery issue stood out in this recording.', drill: 'Try a harder exercise or answer the same question in 20% less time.', metric: null };
}
