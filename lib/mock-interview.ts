import type { Delivery, Pause, Word } from './report';
import { exercises } from './exercises';

/**
 * Mock interview: a feature-flagged test. One interview question, then FOLLOW_UPS follow-ups generated from each
 * answer, then a debrief of the whole conversation. Isolated from sessions: it uses no analysis credits and does not
 * appear in history or progress. The language-model daily spend cap (LLM_DAILY_BUDGET_USD) still applies.
 *
 * MOCK_INTERVIEW_EMAILS: comma-separated emails that see it, or "*" for every signed-in user. Unset means off.
 */
export function mockInterviewEnabled(user: { email: string } | null | undefined) {
  const list = (process.env.MOCK_INTERVIEW_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!user || !list.length) return false;
  return list.includes('*') || list.includes(user.email.toLowerCase());
}

/** Follow-up questions after the opening question. */
export const FOLLOW_UPS = 2;
/** Longest answer per question, in seconds (the server rejects anything over three minutes anyway). */
export const MOCK_ANSWER_SECONDS = 150;

/** The interview questions a mock interview can open with. */
export const mockQuestions = exercises.filter((e) => e.category === 'Job Interviews' && !e.hidden);

/** Seconds between the end of the question and the start of recording (no extra thinking time, like a real interview). */
export const MOCK_COUNTDOWN = 3;

/** Who asks the questions. Picked from the interview id, so a reload keeps the same face and voice. */
export const INTERVIEWERS = [
  { id: 'maya', name: 'Maya', voice: 'Kore', role: 'Hiring manager' },
  { id: 'daniel', name: 'Daniel', voice: 'Charon', role: 'Hiring manager' },
  { id: 'priya', name: 'Priya', voice: 'Leda', role: 'Team lead' },
] as const;
export type Interviewer = (typeof INTERVIEWERS)[number];
export function interviewerFor(interviewId: string): Interviewer {
  let h = 0;
  for (const c of interviewId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return INTERVIEWERS[h % INTERVIEWERS.length];
}

/** Delivery numbers kept per answer (the full Delivery is stored on the turn). */
export type TurnNumbers = Pick<
  Delivery,
  'duration' | 'wpm' | 'fillerCount' | 'fillersPerMin' | 'hesitationCount' | 'pitchSd'
>;

export type MockDebrief = {
  summary: string;
  focus: { title: string; why: string; drill: string };
  answers: { index: number; wentWell: string; toImprove: string; quote: string }[];
  followUps: string;
};

export type MockReport = {
  version: 'mock-1';
  turns: {
    index: number;
    question: string;
    basis: string | null;
    transcript: string;
    words: Word[];
    /** null when the answer couldn't be measured (fast path: transcribed by Gemini, measurement failed). */
    numbers: TurnNumbers | null;
    /** For the annotated transcript; absent on interviews finished before it was stored. */
    pauses?: Pause[];
    restartCount?: number;
  }[];
  debrief: MockDebrief | null;
  debriefError: string | null;
};

/** What the browser gets: no storage keys, words only inside the finished report. */
export function mockView(m: {
  id: string;
  status: string;
  prompt: string;
  exerciseId: string;
  error: string | null;
  report: unknown;
  createdAt: Date;
  expiresAt: Date;
  turns: {
    index: number;
    question: string;
    basis: string | null;
    status: string;
    error: string | null;
    storageKey: string | null;
    voiceKey: string | null;
    voiceState?: string | null;
  }[];
}) {
  return {
    id: m.id,
    status: m.status,
    prompt: m.prompt,
    exerciseId: m.exerciseId,
    error: m.error,
    report: (m.report as MockReport | null) ?? null,
    createdAt: m.createdAt.toISOString(),
    expiresAt: m.expiresAt.toISOString(),
    turns: [...m.turns]
      .sort((a, b) => a.index - b.index)
      .map((t) => ({
        index: t.index,
        question: t.question,
        basis: t.basis,
        status: t.status,
        error: t.error,
        hasAudio: !!t.storageKey,
        // the opening is always available (generated on first request); a follow-up's voice may still be on its way
        voice: (t.index === 0 || t.voiceKey
          ? 'ready'
          : t.voiceState === 'pending'
            ? 'pending'
            : 'none') as 'ready' | 'pending' | 'none',
      })),
    interviewer: interviewerFor(m.id),
  };
}
export type MockView = ReturnType<typeof mockView>;
