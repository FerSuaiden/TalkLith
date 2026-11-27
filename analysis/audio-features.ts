import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

const execFileAsync = promisify(execFile);

export const audioFeaturesSchema = z.object({
  version: z.literal(1),
  duration: z.number().positive(),
  words: z.array(z.object({ w: z.string(), t0: z.number(), t1: z.number(), p: z.number(), filler: z.boolean() })),
  speech: z.array(z.tuple([z.number(), z.number()])),
  pitch: z
    .object({
      median_hz: z.number(),
      sd_st: z.number(),
      range_st: z.number(),
      voiced_s: z.number(),
      windows: z.array(z.object({ t0: z.number(), t1: z.number(), sd: z.number().nullable() })),
    })
    .nullable(),
  timing: z.record(z.string(), z.number()),
  engine: z.record(z.string(), z.string()),
});
export type AudioFeatures = z.infer<typeof audioFeaturesSchema>;

export const pythonBin = () => process.env.TALKLITH_PYTHON || 'python3';
const script = () => path.join(process.cwd(), 'analysis', 'python', 'talklith_audio.py');

/** Runs the Python extractor (Whisper with fillers kept, Silero VAD, Praat pitch) on a 16 kHz mono WAV. */
export async function extractAudioFeatures(wav: string): Promise<AudioFeatures> {
  const { stdout } = await execFileAsync(pythonBin(), [script(), wav], {
    timeout: 10 * 60 * 1000,
    maxBuffer: 16 * 1024 * 1024,
    env: process.env,
  });
  return audioFeaturesSchema.parse(JSON.parse(stdout));
}
