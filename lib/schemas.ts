import { z } from 'zod';
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine(
      (v) => new TextEncoder().encode(v).length <= 72,
      'Password must be at most 72 UTF-8 bytes.',
    ),
});
export const registerSchema = credentialsSchema.extend({ name: z.string().trim().min(2).max(60) });
export const visualSchema = z.object({
  source: z.literal('mediapipe-pose-browser'),
  sampleCount: z.number().int().min(0).max(400),
  validSamples: z.number().int().min(0).max(400),
  coverage: z.number().min(0).max(1),
  shoulderTiltDegrees: z.number().min(0).max(90).nullable(),
  noseDisplacement: z.number().min(0).max(10).nullable(),
  wristTravel: z.number().min(0).max(200).nullable(),
  reason: z.string().max(250).nullable(),
});
const evidence = z
  .string()
  .describe('An exact verbatim substring of the transcript, or empty if unavailable.');
export const contentSchema = z.object({
  summary: z.string(),
  rubric: z.array(
    z.object({
      dimension: z.enum(['Relevance', 'Clarity', 'Structure', 'Conciseness', 'Examples']),
      score: z.number().int().min(1).max(5),
      reason: z.string(),
      evidence,
    }),
  ),
  strengths: z.array(z.object({ title: z.string(), detail: z.string(), evidence })),
  recommendations: z.array(
    z.object({
      title: z.string(),
      observation: z.string(),
      why: z.string(),
      practice: z.string(),
      evidence,
      alternative: z.string().nullable(),
    }),
  ),
});
export type ContentAssessment = z.infer<typeof contentSchema>;
export type VisualSummary = z.infer<typeof visualSchema>;
export type AudioMetrics = {
  duration: number;
  wordCount: number;
  wordsPerMinute: number;
  fillers: { word: string; count: number }[];
  fillerCount: number;
  fillersPer100Words: number;
  repetitions: { phrase: string; count: number }[];
  lowEnergyIntervals: { start: number; end: number; duration: number }[];
  lowEnergySeconds: number;
  longLowEnergyCount: number;
  meanVolumeDb: number | null;
  peakVolumeDb: number | null;
  method: string;
};
export type Report = {
  version: string;
  transcript: string;
  audio: AudioMetrics;
  visual: VisualSummary | null;
  content: ContentAssessment | null;
  contentError: string | null;
  nextExerciseId: string;
  limitations: string[];
};
