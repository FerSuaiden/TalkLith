import { RecordingError } from './errors';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { readRecording, replaceRecording } from '@/lib/storage';
import { getExercise } from '@/lib/exercises';
import { REPORT_VERSION, gazeSchema, isReportV2, type Delivery, type ReportV2 } from '@/lib/report';
import { probeMedia, extractAudio, remuxForPlayback } from './media';
import { parseAcoustics } from './metrics';
import { extractAudioFeatures } from './audio-features';
import { chooseFocus, coachFix, computeBaseline, explainFix, findMoments, measureDelivery } from './delivery';
import { coachResponse } from './coach';
import { coachExplanation } from './explain-coach';
import { getBriefing, type BriefingAudience } from '@/lib/briefings';
import { alert } from '@/lib/alert';
import { customExercise } from '@/lib/custom-questions';
import { BudgetError } from '@/lib/llm-budget';

const LIMITATIONS = [
  'Filler words come from a verbatim transcript. Speech recognition can still miss or mishear a few; check the transcript before acting on a count.',
  'Restarts are found by rule in that transcript: repeated words and phrases started over with the same word. A restart that begins with a different word is not counted.',
  'Pauses are periods without detected voice. Pitch variation is measured relative to your own voice and is most useful compared with your earlier recordings.',
  'Eye contact is estimated on your device from your eyes and head position. At normal webcam distance it can tell looking away or down from looking at the screen area, but not the lens from the centre of the screen.',
  'Content checks are coaching indicators from a language model with quoted evidence, not hiring predictions or scientific diagnoses.',
];

async function userBaseline(userId: string, excludeId: string): Promise<Delivery[]> {
  const rows = await db.session.findMany({
    where: { userId, id: { not: excludeId }, status: { in: ['completed', 'partial'] }, analysisVersion: REPORT_VERSION },
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { report: true },
  });
  return rows.map((r) => r.report).filter(isReportV2).map((r) => r.delivery);
}

export async function processSession(id: string) {
  const session = await db.session.findUniqueOrThrow({ where: { id }, include: { customQuestion: true } });
  if (!session.storageKey) throw new RecordingError('The recording is no longer available. Please try again.');
  const base = getExercise(session.exerciseId);
  if (!base) throw new RecordingError('This exercise is no longer available.');
  // the user's own question: coach against the real prompt
  const exercise = session.customQuestion ? customExercise(session.customQuestion) : base;
  const dir = await mkdtemp(path.join(tmpdir(), 'talklith-'));
  const stage = async (value: string) => {
    await db.session.update({ where: { id }, data: { stage: value, leaseAt: new Date() } });
  };
  try {
    await stage('Checking your recording');
    const ext = session.storageKey.split('.').pop()!;
    const input = path.join(dir, 'input.' + ext);
    await writeFile(input, await readRecording(session.storageKey), { mode: 0o600 });
    const { duration, hasVideo } = await probeMedia(input);
    await db.session.update({ where: { id }, data: { duration, audioOnly: !hasVideo } });
    // seekable copy so the report can jump to moments (best effort)
    const remuxed = path.join(dir, 'playback.' + ext);
    if (await remuxForPlayback(input, remuxed)) await replaceRecording(session.storageKey, await readFile(remuxed), session.mimeType).catch(() => {});

    await stage('Measuring your voice');
    const wav = path.join(dir, 'speech.wav');
    const acoustics = parseAcoustics(await extractAudio(input, wav), duration);
    // a fixed energy threshold is only used to reject nearly empty input, not to measure pauses
    if (acoustics.lowEnergySeconds / duration > 0.96)
      throw new RecordingError('We couldn’t detect enough audible sound. Check your microphone and try again.');

    await stage('Transcribing your response');
    const features = await extractAudioFeatures(wav);
    const baseline = computeBaseline(await userBaseline(session.userId, id));
    const { delivery, words } = measureDelivery(features, baseline);
    const transcript = words.map((w) => w.w).join(' ').trim();
    if (delivery.wordCount < 5 || delivery.speechSeconds < 2)
      throw new RecordingError('We couldn’t transcribe enough speech. Try a clearer or longer recording.');

    await stage('Building your coaching feedback');
    let content: ReportV2['content'] = null;
    let explain: ReportV2['explain'] = null;
    let contentError: string | null = null;
    const ref = session.briefing as { id?: string; audience?: BriefingAudience } | null;
    const briefing = ref ? getBriefing(ref.id) : undefined;
    try {
      if (briefing) explain = await coachExplanation(transcript, briefing, ref?.audience ?? 'general');
      else content = await coachResponse(transcript, exercise);
    } catch (e) {
      contentError =
        'Your voice measurements and transcript are ready. The content feedback could not be completed, so this attempt was returned to your allowance.';
      if (!(e instanceof BudgetError)) await alert('llm_error', `Content feedback failed: ${e instanceof Error ? e.name + ': ' + e.message.slice(0, 200) : 'unknown'}.`);
    }
    const parsedGaze = hasVideo && session.visual ? gazeSchema.safeParse(session.visual) : null;
    const gaze = parsedGaze?.success ? parsedGaze.data : null;
    const analyzed = !!(content || explain);
    const report: ReportV2 = {
      version: REPORT_VERSION,
      kind: briefing ? 'explanation' : 'response',
      briefing: briefing
        ? { id: briefing.id, title: briefing.title, audience: ref?.audience ?? 'general', sourceUrl: briefing.source.url, license: briefing.source.license }
        : null,
      explain,
      transcript,
      words,
      delivery,
      gaze,
      content,
      contentError,
      moments: findMoments(delivery, words, gaze),
      focus: chooseFocus(briefing ? explainFix(explain) : coachFix(content), delivery, gaze),
      nextExerciseId: exercise.nextId,
      limitations: LIMITATIONS,
    };
    await db.$transaction(async (tx) => {
      const updated = await tx.session.updateMany({
        where: { id, status: 'processing' },
        data: {
          status: analyzed ? 'completed' : 'partial',
          stage: 'Feedback ready',
          report: report as unknown as Prisma.InputJsonValue,
          analysisVersion: REPORT_VERSION,
          completedAt: new Date(),
          reserved: analyzed,
        },
      });
      if (updated.count && !analyzed && session.reserved)
        await tx.usageBucket.update({ where: { id: session.usageBucketId }, data: { used: { decrement: 1 } } });
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
