import { isReportV2, type ReportV2 } from './report';
export function practiceStats(
  sessions: { createdAt: Date; duration: number | null; report: unknown; exerciseId: string }[],
  now = new Date(),
) {
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 0, 0, 0);
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  const weekly = sessions.filter((s) => s.createdAt >= weekStart).length;
  const days = new Set(sessions.map((s) => s.createdAt.toISOString().slice(0, 10)));
  let streak = 0;
  const cursor = new Date(now);
  if (!days.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return {
    weekly,
    streak,
    minutes: Math.round(sessions.reduce((n, s) => n + (s.duration || 0), 0) / 60),
    completed: sessions.length,
    days: days.size,
  };
}
export type AttemptMetric = { label: string; previous: number; current: number; unit: string; better: 'lower' | 'higher' | null };
export type AttemptComparison = {
  previousFocus: { key: string; title: string; source: 'content' | 'delivery' };
  /** Did this attempt fix what the previous attempt's report asked you to work on? null when it cannot be judged. */
  resolved: boolean | null;
  metrics: AttemptMetric[];
  checksPassed: { previous: number; current: number; total: number } | null;
  /**
   * Content checks (or the main idea) that moved into or out of "fail" since the previous attempt. pass <-> partial is
   * left out: a single re-analysis of the same answer can move a borderline check between those two.
   */
  changes: { label: string; now: 'pass' | 'partial' | 'fail'; better: boolean }[];
};

const offCamera = (r: ReportV2) => (r.gaze && !r.gaze.reason ? r.gaze.awayShare + r.gaze.downShare : null);

/** Compares a report with the previous attempt at the same exercise (both report 2.0). */
export function comparison(current: ReportV2, previous: unknown): AttemptComparison | null {
  if (!isReportV2(previous)) return null;
  const c = current.delivery;
  const p = previous.delivery;
  const metrics: AttemptMetric[] = [
    { label: 'Filler words', previous: p.fillersPerMin, current: c.fillersPerMin, unit: 'per min', better: 'lower' },
    { label: 'Pace', previous: p.wpm, current: c.wpm, unit: 'wpm', better: null },
  ];
  if (p.pitchSd != null && c.pitchSd != null)
    metrics.push({ label: 'Voice variety', previous: p.pitchSd, current: c.pitchSd, unit: 'st', better: 'higher' });
  const po = offCamera(previous);
  const co = offCamera(current);
  if (po != null && co != null)
    metrics.push({ label: 'Eye contact', previous: Math.round((1 - po) * 100), current: Math.round((1 - co) * 100), unit: '%', better: 'higher' });
  metrics.push({ label: 'Mid-sentence pauses', previous: p.hesitationCount, current: c.hesitationCount, unit: '', better: 'lower' });

  const f = previous.focus;
  let resolved: boolean | null = null;
  const covered = (r: ReportV2) => (r.explain ? r.explain.keyPoints.filter((k) => k.status === 'covered').length : 0);
  if (f.source === 'content' && f.key.startsWith('explain_')) {
    const e = current.explain;
    const check = f.key.slice('explain_'.length);
    if (e)
      resolved =
        check === 'accuracy'
          ? e.inaccuracies.length === 0
          : check === 'main_idea'
            ? e.mainIdea.status === 'captured'
            : check === 'coverage'
              ? covered(current) * 2 >= e.keyPoints.length
              : (e.checks.find((k) => k.check === check)?.status ?? null) === 'pass';
  } else if (f.source === 'content' && f.key !== 'polish') {
    const now = current.content?.checks.find((k) => k.check === f.key)?.status;
    const was = previous.content?.checks.find((k) => k.check === f.key)?.status;
    // "could be stronger" is a pass, so it fixes a failed focus; a focus that was already "could be stronger" needs a clear pass
    resolved = !now ? null : now === 'fail' ? false : now === 'partial' ? was !== 'partial' : true;
  } else if (f.source === 'delivery' && f.metric) {
    const now: Record<string, number | null> = {
      fillersPerMin: c.fillersPerMin,
      eyeContactShare: co == null ? null : Math.round((1 - co) * 100),
      wpm: c.wpm,
      pitchSd: c.pitchSd,
      hesitationCount: c.hesitationCount,
      pausesPerMin: c.duration ? c.pauses.length / (c.duration / 60) : null,
    };
    const v = now[f.metric.name];
    const was = f.metric.value;
    if (v != null)
      resolved =
        f.metric.name === 'pausesPerMin'
          ? v >= 4 || v >= was * 1.5
          : f.metric.name === 'eyeContactShare' || f.metric.name === 'pitchSd'
          ? v >= was * 1.15 || (f.metric.name === 'eyeContactShare' && v >= 80)
          : f.metric.name === 'wpm'
            ? v <= was * 0.92
            : v <= was * 0.7 || (f.metric.name === 'fillersPerMin' && v < 3) || (f.metric.name === 'hesitationCount' && v <= 1);
  }
  if (current.explain && previous.explain)
    metrics.push({ label: 'Key ideas covered', previous: covered(previous), current: covered(current), unit: 'of ' + current.explain.keyPoints.length, better: 'higher' });
  const passed = (r: ReportV2) => r.content?.checks.filter((k) => k.status === 'pass' || k.status === 'partial').length ?? 0;
  const applicable = (r: ReportV2) => r.content?.checks.filter((k) => k.status !== 'not_applicable').length ?? 0;
  const changes: AttemptComparison['changes'] = [];
  const RANK: Record<string, number> = { fail: 0, partial: 1, pass: 2 };
  const flip = (label: string, was: string | undefined, now: string | undefined) => {
    if (!was || !now || !(was in RANK) || !(now in RANK) || was === now || (was !== 'fail' && now !== 'fail')) return;
    changes.push({ label, now: now as 'pass' | 'partial' | 'fail', better: RANK[now] > RANK[was] });
  };
  for (const k of current.content?.checks ?? []) flip(k.label, previous.content?.checks.find((p) => p.check === k.check)?.status, k.status);
  for (const k of current.explain?.checks ?? []) flip(k.label, previous.explain?.checks.find((p) => p.check === k.check)?.status, k.status);
  if (current.explain && previous.explain) {
    const st = (s: string) => (s === 'captured' ? 'pass' : s === 'missed' ? 'fail' : s === 'partial' ? 'partial' : undefined);
    flip('Main idea', st(previous.explain.mainIdea.status), st(current.explain.mainIdea.status));
  }
  changes.sort((a, b) => +b.better - +a.better);
  return {
    previousFocus: { key: f.key, title: f.title, source: f.source },
    resolved,
    changes,
    metrics,
    checksPassed:
      current.content && previous.content ? { previous: passed(previous), current: passed(current), total: Math.max(applicable(current), 1) } : null,
  };
}
