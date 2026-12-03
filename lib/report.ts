import { z } from 'zod';

/** Report format written by the analysis pipeline. Older reports (1.0) are shown in a legacy view. */
export const REPORT_VERSION = '2.0';

/** Eye-contact summary computed in the browser (MediaPipe Face Landmarker). No face geometry leaves the device. */
export const gazeSchema = z.object({
  source: z.literal('mediapipe-face-browser'),
  sampleCount: z.number().int().min(0).max(2000),
  validSamples: z.number().int().min(0).max(2000),
  coverage: z.number().min(0).max(1),
  calibrated: z.boolean(),
  awayShare: z.number().min(0).max(1),
  downShare: z.number().min(0).max(1),
  intervals: z
    .array(
      z.object({
        start: z.number().min(0).max(200),
        end: z.number().min(0).max(200),
        kind: z.enum(['away', 'down']),
      }),
    )
    .max(30),
  reason: z.string().max(250).nullable(),
});
export type GazeSummary = z.infer<typeof gazeSchema>;

/** `restart`: part of a phrase the speaker restarted or repeated (lib/disfluency.ts); absent on older reports. */
export type Word = { w: string; t0: number; t1: number; filler: boolean; restart?: boolean };

export type Pause = { start: number; duration: number; hesitation: boolean; after: string; before: string };

export type DeliveryWindow = { start: number; end: number; wpmSpeaking: number | null; pitchSd: number | null };

export type Baseline = { sessions: number; pitchSd: number | null; wpm: number | null; fillersPerMin: number | null };

export type Delivery = {
  duration: number;
  speechSeconds: number;
  timeToFirstWord: number | null;
  wordCount: number;
  wpm: number;
  wpmSpeaking: number | null;
  fillerCount: number;
  fillersPerMin: number;
  fillerWords: { word: string; count: number }[];
  /** Phrases restarted or repeated ("in the, in college"); absent on reports written before it was measured. */
  restartCount?: number;
  pauses: Pause[];
  hesitationCount: number;
  longestPause: number;
  pitchSd: number | null;
  pitchRange: number | null;
  windows: DeliveryWindow[];
  baseline: Baseline | null;
  method: string;
};

export type MomentKind = 'filler_cluster' | 'hesitation_pause' | 'rushing' | 'flat_voice' | 'looked_away' | 'reading_notes';
export type Moment = { start: number; end: number; kind: MomentKind; title: string; detail: string };

export type FocusKey =
  | 'fillers'
  | 'eye_contact'
  | 'pace'
  | 'vocal_variety'
  | 'pausing'
  | 'pause_more'
  | 'polish'
  | (string & {}); // content check ids

export type Focus = {
  source: 'content' | 'delivery';
  key: FocusKey;
  title: string;
  why: string;
  drill: string;
  /** Delivery focus only: the number the next attempt is compared on. */
  metric: { name: 'fillersPerMin' | 'eyeContactShare' | 'wpm' | 'pitchSd' | 'hesitationCount' | 'pausesPerMin'; value: number; unit: string } | null;
};

/** 'partial' (shown as "could be stronger"): passes, but only just (generic or without proof); absent on older reports. */
export type CheckStatus = 'pass' | 'partial' | 'fail' | 'not_applicable';
export type CoachCheck = { check: string; label: string; status: CheckStatus; evidence: string; note: string };
export type Coach = {
  checkSet: 'interview' | 'general';
  summary: string;
  checks: CoachCheck[];
  topFix: {
    check: string;
    title: string;
    whatToChange: string;
    whyItMatters: string;
    drill: string;
    rewrite: string;
    /** 'your_answer_improved' only when a verification pass found no claims beyond what the speaker said. */
    rewriteKind: 'your_answer_improved' | 'example_structure';
    unsupportedClaims: string[];
  };
  factQuestions: string[];
  strengths: { title: string; evidence: string }[];
  personalRewrite: { answers: string[]; rewrite: string; createdAt: string } | null;
};

/** Read & explain feedback: comprehension checked against the known source. */
export type ExplainFeedback = {
  summary: string;
  mainIdea: { status: 'captured' | 'partial' | 'missed'; evidence: string; note: string };
  keyPoints: { id: string; point: string; status: 'covered' | 'partial' | 'missed'; evidence: string }[];
  inaccuracies: { said: string; issue: string; sourceQuote: string }[];
  checks: { check: string; label: string; status: 'pass' | 'fail'; evidence: string; note: string }[];
  topFix: { check: string; title: string; whatToChange: string; whyItMatters: string; drill: string };
  strengths: { title: string; evidence: string }[];
};

export type ReportV2 = {
  version: '2.0';
  /** 'explanation' for Read & explain sessions (optional for reports written before the mode existed). */
  kind?: 'response' | 'explanation';
  briefing?: { id: string; title: string; audience: string; sourceUrl: string; license: string } | null;
  explain?: ExplainFeedback | null;
  transcript: string;
  words: Word[];
  delivery: Delivery;
  gaze: GazeSummary | null;
  content: Coach | null;
  contentError: string | null;
  moments: Moment[];
  focus: Focus;
  nextExerciseId: string;
  limitations: string[];
  /** The follow-up an interviewer would likely ask next, generated on request (questionId: saved for Pro practice). */
  followUp?: { question: string; basis: string; why: string; questionId: string | null; createdAt: string } | null;
};

export type AnyReport = ReportV2 | { version: string; transcript?: string };

export function isReportV2(report: unknown): report is ReportV2 {
  return !!report && typeof report === 'object' && (report as { version?: string }).version === REPORT_VERSION;
}
