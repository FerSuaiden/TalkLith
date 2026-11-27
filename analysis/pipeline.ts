import { RecordingError } from './errors';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import OpenAI from 'openai';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { readRecording } from '@/lib/storage';
import { getExercise } from '@/lib/exercises';
import { visualSchema, type Report } from '@/lib/schemas';
import { probeMedia, extractAudio } from './media';
import { lexicalMetrics, parseAcoustics } from './metrics';
import { analyzeContent } from './content';
export async function processSession(id: string) {
  const session = await db.session.findUniqueOrThrow({ where: { id } });
  if (!session.storageKey)
    throw new RecordingError('The recording is no longer available. Please try again.');
  const dir = await mkdtemp(path.join(tmpdir(), 'talklith-'));
  const stage = async (value: string) => {
    await db.session.update({ where: { id }, data: { stage: value, leaseAt: new Date() } });
  };
  try {
    await stage('Checking your recording');
    const input = path.join(dir, 'input.' + session.storageKey.split('.').pop());
    await writeFile(input, await readRecording(session.storageKey), { mode: 0o600 });
    const { duration, hasVideo } = await probeMedia(input);
    await db.session.update({ where: { id }, data: { duration, audioOnly: !hasVideo } });
    await stage('Measuring your audio');
    const audio = path.join(dir, 'speech.mp3');
    const log = await extractAudio(input, audio);
    const acoustics = parseAcoustics(log, duration);
    // Energy threshold is only a conservative rejection for nearly empty input, not VAD.
    if (acoustics.lowEnergySeconds / duration > 0.96)
      throw new RecordingError(
        'We couldn’t detect enough audible sound. Check your microphone and try again.',
      );
    await stage('Transcribing your response');
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 90000,
      maxRetries: 1,
    });
    const transcription = await client.audio.transcriptions.create({
      file: createReadStream(audio),
      model: process.env.TRANSCRIPTION_MODEL || 'gpt-transcribe',
      response_format: 'json',
    });
    const transcript = transcription.text?.trim();
    if (!transcript || transcript.length < 8)
      throw new RecordingError(
        'We couldn’t transcribe enough speech. Try a clearer or longer recording.',
      );
    const exercise = getExercise(session.exerciseId)!;
    await stage('Building your coaching feedback');
    let content: Report['content'] = null;
    let contentError: string | null = null;
    try {
      content = await analyzeContent(transcript, exercise);
    } catch {
      contentError =
        'Your audio measurements and transcript are ready. The AI content assessment could not be completed. This attempt was returned to your allowance.';
    }
    const visual = hasVideo && session.visual ? visualSchema.safeParse(session.visual) : null;
    const report: Report = {
      version: '1.0',
      transcript,
      audio: {
        duration,
        ...lexicalMetrics(transcript, duration),
        ...acoustics,
        method:
          'ASR transcript + ffprobe duration; ffmpeg silencedetect -35 dB / 0.5 s and volumedetect. WPM includes pauses. Filler estimates count um, uh, erm and hmm in the transcript only.',
      },
      visual: visual?.success ? visual.data : null,
      content,
      contentError,
      nextExerciseId: exercise.nextId,
      limitations: [
        'Transcript-derived counts may miss words or fillers omitted by speech recognition. Review the transcript before interpreting them.',
        'Low-energy intervals are not verified speech pauses. Background noise and microphone gain affect energy and volume.',
        'Rubric ratings are subjective coaching indicators, not scientific diagnoses or hiring predictions.',
        'Visual measurements, if available, were computed on your device and depend on camera angle, framing and landmark visibility.',
      ],
    };
    await db.$transaction(async (tx) => {
      const updated = await tx.session.updateMany({
        where: { id, status: 'processing' },
        data: {
          status: content ? 'completed' : 'partial',
          stage: 'Feedback ready',
          report: report as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
          reserved: !!content,
        },
      });
      if (updated.count && !content && session.reserved)
        await tx.usageBucket.update({
          where: { id: session.usageBucketId },
          data: { used: { decrement: 1 } },
        });
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
