import type { Report } from './schemas';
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
export function comparison(current: Report, previous: Report | null) {
  if (!previous || previous.version !== current.version) return null;
  return {
    pace: current.audio.wordsPerMinute - previous.audio.wordsPerMinute,
    fillers:
      Math.round((current.audio.fillersPer100Words - previous.audio.fillersPer100Words) * 10) / 10,
    structure: current.content?.rubric.find((r) => r.dimension === 'Structure')?.score ?? null,
    previousStructure:
      previous.content?.rubric.find((r) => r.dimension === 'Structure')?.score ?? null,
  };
}
