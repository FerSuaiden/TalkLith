import type { CustomQuestion } from '@prisma/client';
import { CUSTOM_EXERCISE_ID, getExercise, type Exercise } from './exercises';
import { getBriefing } from './briefings';

export const MAX_CUSTOM_QUESTIONS = 40;
export const QUESTION_SOURCES = { own: 'Your question', job_posting: 'From your job posting', follow_up: 'Follow-up' } as const;

/** A short title for lists: the question itself, cut at a word boundary. */
export function shortTitle(prompt: string, max = 60) {
  const p = prompt.trim().replace(/\s+/g, ' ');
  if (p.length <= max) return p;
  const cut = p.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 30)).replace(/[,;:.]$/, '') + '…';
}

/** The built-in "your question" exercise with the user's prompt (so the coach judges the real question). */
export function customExercise(q: Pick<CustomQuestion, 'prompt'>): Exercise {
  const base = getExercise(CUSTOM_EXERCISE_ID)!;
  return { ...base, title: shortTitle(q.prompt), prompt: q.prompt };
}

/** Title and category for a session in lists: the topic for Read & explain, the question for own questions. */
export function sessionLabel(s: { exerciseId: string; briefing?: unknown; customQuestion?: Pick<CustomQuestion, 'prompt'> | null }) {
  if (s.customQuestion) return { title: shortTitle(s.customQuestion.prompt), category: 'Your question' };
  const b = s.briefing as { id?: string } | null | undefined;
  if (b?.id) return { title: getBriefing(b.id)?.title ?? 'Read & explain', category: 'Read & explain' };
  const e = getExercise(s.exerciseId);
  return { title: e?.title ?? 'Practice', category: e?.category ?? '' };
}
