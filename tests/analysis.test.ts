import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseAcoustics } from '@/analysis/metrics';
import { chooseFocus, coachFix, computeBaseline, explainFix, findMoments, isHesitation, measureDelivery } from '@/analysis/delivery';
import { faceFeatures, summarizeGaze, type FaceSample } from '@/analysis/gaze';
import type { AudioFeatures } from '@/analysis/audio-features';
import { isPro } from '@/lib/entitlement';
import { comparison, practiceStats } from '@/lib/progress';
import { credentialsSchema } from '@/lib/schemas';
import { reportForPlan } from '@/lib/report-access';
import type { Coach, Delivery, ReportV2 } from '@/lib/report';
import { getExercise } from '@/lib/exercises';
import { findRestarts, pauseContext } from '@/lib/disfluency';

const llm = vi.hoisted(() => ({ generateStructured: vi.fn() }));
vi.mock('@/lib/llm', () => ({ generateStructured: llm.generateStructured }));

const word = (w: string, t0: number, filler = false) => ({ w, t0, t1: t0 + 0.3, p: 0.9, filler });
function features(over: Partial<AudioFeatures> = {}): AudioFeatures {
  return {
    version: 1,
    duration: 60,
    words: [],
    // a pause about every 6 s, like a calm speaker (fewer than 4 a minute triggers the "pause more" focus)
    speech: Array.from({ length: 10 }, (_, i) => [i * 6, i * 6 + 5.2] as [number, number]),
    pitch: { median_hz: 120, sd_st: 4, range_st: 9, voiced_s: 30, windows: [0, 15, 30, 45].map((t) => ({ t0: t, t1: t + 15, sd: 4 })) },
    timing: {},
    engine: {},
    ...over,
  };
}
const coach = (over: Partial<Coach['topFix']> = {}, checks: Coach['checks'] = []): Coach => ({
  checkSet: 'interview',
  summary: 's',
  checks,
  topFix: { check: 'polish', title: 'Polish', whatToChange: 'x', whyItMatters: 'y', drill: 'z', rewrite: '', rewriteKind: 'your_answer_improved', unsupportedClaims: [], ...over },
  factQuestions: [],
  strengths: [],
  personalRewrite: null,
});

describe('energy pre-check', () => {
  it('clamps trailing low-energy intervals to media duration', () => {
    const r = parseAcoustics('silence_start: 1\nsilence_end: 3.2\nsilence_start: 8\nmean_volume: -21.5 dB\nmax_volume: -2.1 dB', 10);
    expect(r.lowEnergySeconds).toBe(4.2);
    expect(r.meanVolumeDb).toBe(-21.5);
  });
  it('does not replace missing amplitude data with zeros', () => {
    expect(parseAcoustics('', 20)).toMatchObject({ meanVolumeDb: null, peakVolumeDb: null, lowEnergyIntervals: [] });
  });
});

describe('delivery measurements', () => {
  it('separates hesitation pauses from natural clause boundaries (rule validated on real speech)', () => {
    expect(isHesitation('from', 'channels')).toBe(true);
    expect(isHesitation('spent', 'two')).toBe(true);
    expect(isHesitation('agency', 'where')).toBe(false);
    expect(isHesitation('decisions', 'and')).toBe(false);
    expect(isHesitation('team.', 'My')).toBe(false);
    expect(isHesitation('the,', 'reporting')).toBe(true);
    expect(isHesitation('explaining,', 'numbers')).toBe(false);
  });
  it('counts fillers, pace without fillers, and pauses from voice activity', () => {
    const words = [word('So', 0.5), word('umm,', 1, true), word('I', 1.5), word('moved', 2), word('from', 2.5), word('channels', 4.2), word('Uh,', 5, true), word('done.', 5.5)];
    const { delivery, words: out } = measureDelivery(
      features({ duration: 30, words, speech: [[0.4, 2.8], [4.1, 6], [7, 30]] }),
      null,
    );
    expect(delivery.fillerCount).toBe(2);
    expect(delivery.wordCount).toBe(6);
    expect(delivery.wpm).toBe(12);
    expect(delivery.fillerWords).toEqual([
      { word: 'um', count: 1 },
      { word: 'uh', count: 1 },
    ]);
    expect(delivery.pauses).toHaveLength(2);
    expect(delivery.pauses[0]).toMatchObject({ after: 'from', before: 'channels', hesitation: true });
    expect(delivery.pauses[1]).toMatchObject({ after: 'done.', hesitation: false });
    expect(out.map((w) => w.filler)).toEqual([false, true, false, false, false, false, true, false]);
  });
  // words 0.35 s apart with no silence between them, so only punctuation and fillers mark a break
  const say = (text: string) => text.split(' ').map((w, i) => word(w, i * 0.35, /^(um|uh)\W*$/i.test(w)));
  const spans = (ws: ReturnType<typeof say>) => findRestarts(ws).map(([a, b]) => ws.slice(a, b + 1).map((w) => w.w).join(' '));
  it('finds restarts and repetitions, but not emphasis or grammatical doubles', () => {
    const ws = say("When I, when I started in the, in college I joined, uh, I joined two clubs. I'll, I'll be very, very useful, for example, for the team. I had had that that idea");
    expect(spans(ws)).toEqual(['When I,', 'in the,', 'I joined,', "I'll,"]);
    expect(spans(say('as a person, as a student, no, no, I did it'))).toEqual([]);
  });
  it('marks restarts in the transcript and counts them apart from fillers', () => {
    const words = say('I was, um, I was the lead. We cut it to, to four days.');
    const { delivery, words: out } = measureDelivery(features({ duration: 30, words }), null);
    expect(delivery.restartCount).toBe(2);
    expect(delivery.fillerCount).toBe(1);
    expect(out.filter((w) => w.restart).map((w) => w.w)).toEqual(['I', 'was,', 'to,']);
  });
  it('shows the words around a pause, with the pause position', () => {
    // a 1.5 s silence after "mapped"
    const ws = say('At my internship I mapped why returns took nine days').map((w, i) => (i > 4 ? { ...w, t0: w.t0 + 1.5, t1: w.t1 + 1.5 } : w));
    const c = pauseContext(ws, { start: ws[4].t1 + 0.05 }, 3);
    expect(c.before.map((w) => w.w)).toEqual(['internship', 'I', 'mapped']);
    expect(c.after.map((w) => w.w)).toEqual(['why', 'returns', 'took']);
    expect([c.cutBefore, c.cutAfter]).toEqual([true, true]);
    const words = [word('So', 0.5), word('I', 1.5), word('moved', 2), word('from', 2.5), word('channels', 4.2), word('done.', 5.5)];
    const { delivery, words: out } = measureDelivery(features({ duration: 30, words, speech: [[0.4, 2.8], [4.1, 6], [7, 30]] }), null);
    expect(findMoments(delivery, out, null).find((m) => m.kind === 'hesitation_pause')!.detail).toContain('"So I moved from ⏸ channels done."');
  });
  it('needs at least two earlier recordings for a personal baseline', () => {
    const d = (pitchSd: number) => ({ pitchSd, wpm: 150, fillersPerMin: 2 }) as Delivery;
    expect(computeBaseline([d(4)])).toBeNull();
    expect(computeBaseline([d(4), d(5), d(3)])).toMatchObject({ sessions: 3, pitchSd: 4, wpm: 150 });
  });
});

describe('moments and focus', () => {
  const fillersAt = (ts: number[]) => ts.map((t) => word('um', t, true));
  it('flags the densest filler stretch and a flat voice relative to the speaker baseline', () => {
    const f = features({ speech: [[0, 60]], words: [...fillersAt([10, 12, 13, 15, 17]), word('ok', 30)], pitch: { ...features().pitch!, sd_st: 1.7, windows: [0, 15, 30, 45].map((t) => ({ t0: t, t1: t + 15, sd: 1.7 })) } });
    const { delivery, words } = measureDelivery(f, { sessions: 3, pitchSd: 4.5, wpm: 150, fillersPerMin: 1 });
    const moments = findMoments(delivery, words, null);
    expect(moments.map((m) => m.kind).sort()).toEqual(['filler_cluster', 'flat_voice']);
    expect(moments.find((m) => m.kind === 'filler_cluster')).toMatchObject({ start: 10, title: '5 filler words in 10 seconds' });
    expect(moments.map((m) => m.start)).toEqual([...moments.map((m) => m.start)].sort((a, b) => a - b));
  });
  it('turns long glances down into a reading-notes moment', () => {
    const { delivery, words } = measureDelivery(features(), null);
    const gaze = { source: 'mediapipe-face-browser' as const, sampleCount: 200, validSamples: 200, coverage: 1, calibrated: true, awayShare: 0, downShare: 0.1, intervals: [{ start: 20, end: 26, kind: 'down' as const }], reason: null };
    expect(findMoments(delivery, words, gaze)).toEqual([expect.objectContaining({ kind: 'reading_notes', start: 20, end: 26 })]);
  });
  it('puts an important content gap before delivery, and delivery before content polish', () => {
    const { delivery } = measureDelivery(features({ words: fillersAt([1, 5, 9, 14, 18, 22, 30, 40]) }), null);
    expect(chooseFocus(coachFix(coach({ check: 'genuine_reflection', title: 'Own a real failure' }, [{ check: 'genuine_reflection', label: 'genuine_reflection', status: 'fail', evidence: '', note: '' }])), delivery, null)).toMatchObject({ source: 'content', key: 'genuine_reflection' });
    expect(chooseFocus(coachFix(coach({ check: 'concise_setup' }, [{ check: 'concise_setup', label: 'concise_setup', status: 'fail', evidence: '', note: '' }])), delivery, null)).toMatchObject({ source: 'delivery', key: 'fillers', metric: { value: 8 } });
    const calm = measureDelivery(features(), null).delivery;
    expect(chooseFocus(coachFix(coach({ check: 'concise_setup', title: 'Shorter setup' }, [{ check: 'concise_setup', label: 'concise_setup', status: 'fail', evidence: '', note: '' }])), calm, null)).toMatchObject({ source: 'content', key: 'concise_setup' });
    expect(chooseFocus(coachFix(coach()), calm, null)).toMatchObject({ key: 'polish' });
  });
  it('does not let a fix on a passing check outrank delivery (strong answers)', () => {
    const { delivery } = measureDelivery(features({ words: [1, 5, 9, 14, 18, 22, 30, 40].map((t) => word('um', t, true)) }), null);
    const c = coach({ check: 'clear_main_point', title: 'Sharpen the point' }, [{ check: 'clear_main_point', label: 'Clear main point', status: 'pass', evidence: '', note: '' }]);
    expect(chooseFocus(coachFix(c), delivery, null)).toMatchObject({ source: 'delivery', key: 'fillers' });
    expect(chooseFocus(coachFix(c), measureDelivery(features(), null).delivery, null)).toMatchObject({ source: 'content', key: 'polish' });
  });
  it('asks for more pauses when a long answer barely breathes (TED-validated signal)', () => {
    const breathless = measureDelivery(features({ duration: 60, speech: [[0, 30], [30.6, 60]] }), null).delivery;
    expect(chooseFocus(null, breathless, null)).toMatchObject({ source: 'delivery', key: 'pause_more', metric: { name: 'pausesPerMin', value: 1 } });
    const calm = measureDelivery(
      features({ duration: 60, speech: Array.from({ length: 10 }, (_, i) => [i * 6, i * 6 + 5.2] as [number, number]) }),
      null,
    ).delivery;
    expect(chooseFocus(null, calm, null)).toMatchObject({ key: 'polish' });
  });
  it('does not let a polish suggestion hide a failed high-priority check', () => {
    const calm = measureDelivery(features(), null).delivery;
    const c = coach({}, [{ check: 'answers_question', label: 'Answers the question', status: 'fail', evidence: '', note: 'You described your hobbies.' }]);
    expect(chooseFocus(coachFix(c), calm, null)).toMatchObject({ source: 'content', key: 'answers_question', why: 'You described your hobbies.' });
  });
  it('keeps a "could be stronger" fix below a clear delivery issue, but tracks its check', () => {
    const partial = coach({ check: 'relevance_to_role', title: 'Prove the skill' }, [{ check: 'relevance_to_role', label: 'Relevant to the role', status: 'partial', evidence: '', note: 'Generic claim.' }]);
    const fix = coachFix(partial)!;
    expect(fix).toMatchObject({ key: 'relevance_to_role', high: false });
    expect(chooseFocus(fix, measureDelivery(features(), null).delivery, null)).toMatchObject({ source: 'content', key: 'relevance_to_role' });
    const fillers = measureDelivery(features({ words: Array.from({ length: 8 }, (_, i) => word('um', i * 5, true)) }), null).delivery;
    expect(chooseFocus(fix, fillers, null)).toMatchObject({ source: 'delivery', key: 'fillers' });
  });
});

describe('eye contact (on-device summary)', () => {
  const sample = (t: number, irisH: number, eyeOpen = 0.6, headTurn = 0): FaceSample => ({ t, detected: true, irisH, eyeOpen, headTurn });
  it('calibrates on the camera and reports sustained looking down or away, ignoring short glances', () => {
    const cal = [0, 0.25, 0.5, 0.75, 1].map((t) => sample(t, 0));
    const rec: FaceSample[] = [];
    for (let t = 0; t < 30; t += 0.25) {
      if (t >= 5 && t < 8) rec.push(sample(t, 0, 0.32)); // keyboard: eyelids drop
      else if (t >= 15 && t < 18) rec.push(sample(t, 0.11)); // to the side
      else if (t >= 22 && t < 22.5) rec.push(sample(t, 0.11)); // brief glance
      else rec.push(sample(t, 0.005));
    }
    const g = summarizeGaze(cal, rec);
    expect(g.calibrated).toBe(true);
    expect(g.intervals.map((i) => i.kind)).toEqual(['down', 'away']);
    expect(g.intervals[0].start).toBe(5);
    expect(g.downShare).toBeCloseTo(0.1, 1);
  });
  it('declines to estimate when the face is rarely visible', () => {
    const rec = Array.from({ length: 40 }, (_, i) => ({ t: i * 0.25, detected: i % 3 === 0, irisH: 0, eyeOpen: 0.6, headTurn: 0 }));
    expect(summarizeGaze([], rec).reason).toMatch(/not visible/);
  });
  it('derives features from the 478-point mesh', () => {
    const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    Object.assign(lm, { 33: { x: 0.4, y: 0.5 }, 133: { x: 0.45, y: 0.5 }, 159: { x: 0.425, y: 0.49 }, 145: { x: 0.425, y: 0.52 }, 468: { x: 0.43, y: 0.5 } });
    Object.assign(lm, { 362: { x: 0.55, y: 0.5 }, 263: { x: 0.6, y: 0.5 }, 386: { x: 0.575, y: 0.49 }, 374: { x: 0.575, y: 0.52 }, 473: { x: 0.58, y: 0.5 } });
    Object.assign(lm, { 234: { x: 0.35, y: 0.5 }, 454: { x: 0.65, y: 0.5 }, 1: { x: 0.5, y: 0.55 } });
    const f = faceFeatures(lm)!;
    expect(f.irisH).toBeCloseTo(0.1, 5);
    expect(f.eyeOpen).toBeCloseTo(0.6, 5);
    expect(f.headTurn).toBeCloseTo(0, 5);
    expect(faceFeatures(lm.slice(0, 400))).toBeNull();
  });
});

describe('content coaching', () => {
  beforeEach(() => llm.generateStructured.mockReset());
  const transcript = 'Honestly I do not fail very often, because I am a pretty organized person.';
  it('drops unverifiable quotes and labels invented rewrites as example structures', async () => {
    const { coachResponse } = await import('@/analysis/coach');
    llm.generateStructured
      .mockResolvedValueOnce({
        summary: 'Clear but not a real failure.',
        checks: [
          { check: 'genuine_reflection', basis: 'I do not fail very often', status: 'fail', note: 'Disguised strength.', could_be_stronger: false },
          { check: 'genuine_reflection', basis: '', status: 'pass', note: 'duplicate', could_be_stronger: false },
          { check: 'answers_question', basis: 'Honestly I do not fail', status: 'pass', note: 'ok', could_be_stronger: true },
        ],
        quotes: [
          { check: 'genuine_reflection', words: 'I do not fail very often' },
          { check: 'answers_question', words: 'words never said here' },
        ],
        top_fix: { check: 'genuine_reflection', title: 'Share a real failure', what_to_change: 'x', why_it_matters: 'y', drill: 'z', rewrite: 'I missed a client deadline at Acme.' },
        fact_questions: ['What went wrong?'],
        strengths: [{ title: 'Honest', evidence: 'pretty organized person' }],
      })
      .mockResolvedValueOnce({ unsupported_claims: ['missed a client deadline at Acme'] });
    const c = await coachResponse(transcript, { ...getExercise('a-challenge-you-solved')!, prompt: 'Tell me about a time you failed.' });
    expect(c.checks.map((k) => [k.check, k.status, k.evidence])).toEqual([
      ['answers_question', 'partial', ''],
      ['genuine_reflection', 'fail', 'I do not fail very often'],
    ]);
    expect(c.topFix.rewriteKind).toBe('example_structure');
    expect(c.strengths).toHaveLength(1);
    expect(c.factQuestions).toEqual(['What went wrong?']);
  });
  it('tailors the interview checklist to the question instead of showing n/a items', async () => {
    const { checkSet } = await import('@/analysis/coach');
    const ids = (prompt: string) => checkSet({ ...getExercise('tell-your-story')!, prompt }).map((c) => c.id);
    expect(ids('Tell me about yourself.')).not.toContain('specific_example');
    expect(ids('Why do you want to work here?')).not.toContain('specific_example');
    expect(ids('Tell me about a time you had a conflict with a coworker.')).toContain('specific_example');
    expect(ids("Tell me about a project you're proud of.")).toContain('specific_example');
    expect(ids('Tell me about a time you failed.')).toEqual(expect.arrayContaining(['specific_example', 'genuine_reflection']));
    expect(ids('Tell me about a time you led a team.')).not.toContain('genuine_reflection');
  });
  it('asks "tell me about yourself" for what you would bring, but not a story about a past situation', async () => {
    const { checkSet } = await import('@/analysis/coach');
    const relevance = (prompt: string) => checkSet({ ...getExercise('tell-your-story')!, prompt }).find((c) => c.id === 'relevance_to_role')!.definition;
    expect(relevance('Tell me about yourself.')).toMatch(/what the speaker would bring/);
    expect(relevance('Tell me about a time you had to meet a tight deadline.')).toMatch(/does not need to say what the speaker would bring/);
  });
  it('uses the general checklist outside job interviews', async () => {
    const { checkSet } = await import('@/analysis/coach');
    expect(checkSet(getExercise('the-project-update')!).map((c) => c.id)).toContain('clear_main_point');
    expect(checkSet(getExercise('tell-your-story')!).map((c) => c.id)).toContain('answers_question');
  });
});

describe('attempt comparison and access', () => {
  const report = (over: Partial<Delivery>, focus: Partial<ReportV2['focus']> = {}, checks: Coach['checks'] = []): ReportV2 =>
    ({
      version: '2.0',
      delivery: { fillersPerMin: 8, wpm: 150, pitchSd: 4, hesitationCount: 1, ...over },
      gaze: null,
      content: checks.length ? coach({}, checks) : null,
      focus: { source: 'delivery', key: 'fillers', title: 'Fillers', why: '', drill: '', metric: { name: 'fillersPerMin', value: 8, unit: '' }, ...focus },
    }) as ReportV2;
  it('does not compare incompatible analysis versions', () => {
    expect(comparison(report({}), { version: '1.0' })).toBeNull();
  });
  it('tells whether the previous focus was fixed', () => {
    expect(comparison(report({ fillersPerMin: 2 }), report({}))?.resolved).toBe(true);
    expect(comparison(report({ fillersPerMin: 7.5 }), report({}))?.resolved).toBe(false);
    const prev = report({}, { source: 'content', key: 'result_stated', title: 'State the result', metric: null });
    const now = report({}, {}, [{ check: 'result_stated', label: 'States the result', status: 'pass', evidence: '', note: '' }]);
    expect(comparison(now, prev)?.resolved).toBe(true);
    // "could be stronger" passes, so it fixes a failed focus; a focus that was already "could be stronger" needs a clear pass
    const chk1 = (status: Coach['checks'][number]['status']) => [{ check: 'result_stated', label: 'States the result', status, evidence: '', note: '' }];
    const prevFail = report({}, { source: 'content', key: 'result_stated', title: 'State the result', metric: null }, chk1('fail'));
    expect(comparison(report({}, {}, chk1('partial')), prevFail)?.resolved).toBe(true);
    const prevPartial = report({}, { source: 'content', key: 'result_stated', title: 'State the result', metric: null }, chk1('partial'));
    expect(comparison(report({}, {}, chk1('partial')), prevPartial)?.resolved).toBe(false);
    expect(comparison(report({}, {}, chk1('pass')), prevPartial)?.resolved).toBe(true);
  });
  it('lists the content checks that moved into or out of a fail since the last attempt, improvements first', () => {
    const chk = (check: string, status: Coach['checks'][number]['status']) => ({ check, label: check, status, evidence: '', note: '' });
    const prev = report({}, {}, [chk('result_stated', 'fail'), chk('concise_setup', 'pass'), chk('clear_language', 'not_applicable'), chk('personal_ownership', 'fail'), chk('relevance_to_role', 'partial')]);
    const now = report({}, {}, [chk('result_stated', 'pass'), chk('concise_setup', 'fail'), chk('clear_language', 'pass'), chk('personal_ownership', 'partial'), chk('relevance_to_role', 'pass')]);
    expect(comparison(now, prev)?.changes).toEqual([
      { label: 'result_stated', now: 'pass', better: true },
      { label: 'personal_ownership', now: 'partial', better: true },
      { label: 'concise_setup', now: 'fail', better: false },
    ]);
  });
  it('shows the full report on every plan', () => {
    const r = report({});
    expect(reportForPlan(r, false)).toBe(r);
  });
});

describe('accounts and activity', () => {
  it('enforces paid period dates rather than trusting active status', () => {
    const now = new Date('2026-11-08');
    expect(isPro({ subscriptionStatus: 'active', periodStart: new Date('2026-11-01'), periodEnd: new Date('2026-12-01') }, now)).toBe(true);
    expect(isPro({ subscriptionStatus: 'active', periodStart: new Date('2026-10-01'), periodEnd: new Date('2026-11-01') }, now)).toBe(false);
    expect(isPro({ subscriptionStatus: 'past_due', periodStart: new Date('2026-11-01'), periodEnd: new Date('2026-12-01') }, now)).toBe(false);
  });
  it('normalizes account email and prevents bcrypt Unicode truncation', () => {
    expect(credentialsSchema.parse({ email: ' USER@EXAMPLE.COM ', password: 'long-password' }).email).toBe('user@example.com');
    expect(credentialsSchema.safeParse({ email: 'a@b.com', password: '🔒'.repeat(20) }).success).toBe(false);
  });
  it('keeps streak and weekly practice separate from performance', () => {
    const sessions = ['2026-11-06', '2026-11-07', '2026-11-08'].map((date) => ({ createdAt: new Date(date + 'T12:00:00Z'), duration: 60, report: null, exerciseId: 'tell-your-story' }));
    expect(practiceStats(sessions, new Date('2026-11-08T18:00:00Z'))).toMatchObject({ streak: 3, weekly: 3, minutes: 3, completed: 3 });
  });
});

describe('read & explain', () => {
  beforeEach(() => llm.generateStructured.mockReset());
  it('ships only real, attributed excerpts whose key points quote the excerpt exactly', async () => {
    const { briefings, briefingText } = await import('@/lib/briefings');
    expect(briefings.length).toBeGreaterThanOrEqual(40);
    expect(new Set(briefings.map((b) => b.id)).size).toBe(briefings.length);
    for (const b of briefings) {
      const text = briefingText(b);
      expect(b.source.license).toBe('CC BY-SA 4.0');
      expect(b.source.url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
      expect(b.words).toBeGreaterThanOrEqual(350);
      expect(b.words).toBeLessThanOrEqual(900);
      expect(b.keyPoints.length).toBeGreaterThanOrEqual(3);
      for (const k of b.keyPoints) expect(text.includes(k.quote)).toBe(true);
    }
  });
  it('keeps only inaccuracies the speaker verifiably said and marks unreported key points as missed', async () => {
    const { coachExplanation } = await import('@/analysis/explain-coach');
    const { getBriefing } = await import('@/lib/briefings');
    const b = getBriefing('base-rate-fallacy')!;
    const transcript = 'The base rate fallacy was discovered by Einstein. People ignore how common something is.';
    llm.generateStructured.mockResolvedValueOnce({
      summary: 'Mostly right, one invented fact.',
      main_idea: { status: 'captured', evidence: 'People ignore how common something is', note: 'ok' },
      key_points: [{ id: b.keyPoints[0].id, status: 'covered', evidence: 'People ignore how common something is' }],
      inaccuracies: [
        { said: 'The base rate fallacy was discovered by Einstein', issue: 'Not in the article.', source_quote: 'not a real source quote' },
        { said: 'words the speaker never said', issue: 'x', source_quote: '' },
      ],
      checks: [{ check: 'own_example', status: 'fail', evidence: '', note: 'No example.' }],
      top_fix: { check: 'accuracy', title: 'Stick to the article', what_to_change: 'x', why_it_matters: 'y', drill: 'z' },
      strengths: [],
    });
    const f = await coachExplanation(transcript, b, 'friend');
    expect(f.inaccuracies).toEqual([{ said: 'The base rate fallacy was discovered by Einstein', issue: 'Not in the article.', sourceQuote: '' }]);
    expect(f.keyPoints[0].status).toBe('covered');
    expect(f.keyPoints.slice(1).every((k) => k.status === 'missed')).toBe(true);
    const calm = measureDelivery(features(), null).delivery;
    expect(chooseFocus(explainFix(f), calm, null)).toMatchObject({ source: 'content', key: 'explain_accuracy' });
  });
  it('treats explanation polish as lower priority than a clear delivery issue', () => {
    const fix = explainFix({ topFix: { check: 'clear_close', title: 'Land the point', whatToChange: '', whyItMatters: '', drill: '' } } as never);
    const { delivery } = measureDelivery(features({ words: [1, 5, 9, 14, 18, 22, 30, 40].map((t) => word('um', t, true)) }), null);
    expect(chooseFocus(fix, delivery, null)).toMatchObject({ source: 'delivery', key: 'fillers' });
  });
});
