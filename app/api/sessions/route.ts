import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/auth';
import { MAX_BYTES, analysisReady, retentionHours } from '@/lib/config';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { gazeSchema } from '@/lib/report';
import { hasAcceptedTerms } from '@/lib/legal';
import { AUDIENCES, EXPLAIN_EXERCISE_ID, getBriefing } from '@/lib/briefings';
import { reserveSession, failSession } from '@/lib/entitlement';
import { storeRecording, deleteRecording } from '@/lib/storage';
import { rateLimit } from '@/lib/rate-limit';
import { db } from '@/lib/db';
export const runtime = 'nodejs';
const formats: Record<string, string> = {
  'video/webm': 'webm',
  'audio/webm': 'webm',
  'video/mp4': 'mp4',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
};
export async function POST(request: Request) {
  let id: string | undefined;
  let key: string | undefined;
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('upload:' + user.id, 12, 3600);
    if (!analysisReady())
      throw new ApiError(
        503,
        'AI analysis is not configured yet. You can still record and review your practice locally.',
      );
    const length = Number(request.headers.get('content-length'));
    if (!Number.isFinite(length) || length <= 0 || length > MAX_BYTES + 65536)
      throw new ApiError(413, 'Recordings must be smaller than 24 MB. Try a shorter recording.');
    const form = await request.formData();
    // consent is given once, at sign-up (or on the re-acceptance screen after a policy update)
    if (!hasAcceptedTerms(user))
      throw new ApiError(403, 'Please review and accept the updated Terms and Privacy Notice to continue.');
    const file = form.get('recording');
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES)
      throw new ApiError(400, 'Choose a recording smaller than 24 MB.');
    const mime = file.type.split(';')[0];
    if (!formats[mime]) throw new ApiError(415, 'Use a WebM, MP4, WAV, OGG, or MP3 recording.');
    let visual: Prisma.InputJsonValue | undefined;
    if (form.get('visual'))
      visual = gazeSchema.parse(JSON.parse(String(form.get('visual')))) as Prisma.InputJsonValue;
    let briefing: Prisma.InputJsonValue | undefined;
    if (form.get('exerciseId') === EXPLAIN_EXERCISE_ID) {
      const b = getBriefing(String(form.get('briefingId') ?? ''));
      const audience = String(form.get('audience') ?? '');
      if (!b || !AUDIENCES.some((x) => x.id === audience)) throw new ApiError(400, 'Choose a topic to explain.');
      briefing = { id: b.id, audience };
    }
    key = randomUUID() + '.' + formats[mime];
    const session = await reserveSession(user.id, {
      exerciseId: String(form.get('exerciseId')),
      mimeType: mime,
      audioOnly: form.get('audioOnly') === 'true',
      visual,
      briefing,
      consentAt: user.termsAcceptedAt ?? new Date(),
      expiresAt: new Date(Date.now() + retentionHours() * 3600000),
      storageKey: key,
    });
    id = session.id;
    await storeRecording(key, Buffer.from(await file.arrayBuffer()), mime);
    await db.session.update({
      where: { id },
      data: { status: 'queued', stage: 'Waiting for analysis' },
    });
    return NextResponse.json({ id }, { status: 202 });
  } catch (error) {
    if (id)
      await failSession(id, 'The upload could not be saved. Your analysis credit was returned.');
    if (key) await deleteRecording(key).catch(() => {});
    return apiError(error);
  }
}
