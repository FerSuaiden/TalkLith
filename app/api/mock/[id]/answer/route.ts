import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { MAX_BYTES } from '@/lib/config';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { storeRecording, deleteRecording } from '@/lib/storage';
import { db } from '@/lib/db';
import { mockInterviewEnabled } from '@/lib/mock-interview';
export const runtime = 'nodejs';
const formats: Record<string, string> = {
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
};

/** The spoken answer to the current question. The worker transcribes it and adds the next question. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let key: string | undefined;
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    await rateLimit('mock-answer:' + user.id, 40, 3600);
    const { id } = await params;
    const length = Number(request.headers.get('content-length'));
    if (!Number.isFinite(length) || length <= 0 || length > MAX_BYTES + 65536)
      throw new ApiError(413, 'Answers must be smaller than 24 MB.');
    const form = await request.formData();
    const index = Number(form.get('index'));
    const file = form.get('recording');
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES)
      throw new ApiError(400, 'Record an answer first.');
    const mime = file.type.split(';')[0];
    if (!formats[mime]) throw new ApiError(415, 'This browser recorded an unsupported format.');
    const interview = await db.mockInterview.findFirst({
      where: { id, userId: user.id },
      include: { turns: true },
    });
    if (!interview) throw new ApiError(404, 'Mock interview not found.');
    if (interview.status !== 'active')
      throw new ApiError(409, 'This mock interview is already finished.');
    const turn = interview.turns.find((t) => t.index === index);
    const latest = Math.max(...interview.turns.map((t) => t.index));
    if (!turn || turn.index !== latest || !['asked', 'failed'].includes(turn.status))
      throw new ApiError(409, 'This question was already answered. Refresh the page.');
    key = randomUUID() + '.' + formats[mime];
    await storeRecording(key, Buffer.from(await file.arrayBuffer()), mime);
    const updated = await db.mockTurn.updateMany({
      where: { id: turn.id, status: { in: ['asked', 'failed'] } },
      data: {
        status: 'queued',
        storageKey: key,
        mimeType: mime,
        answeredAt: new Date(),
        error: null,
      },
    });
    if (!updated.count)
      throw new ApiError(409, 'This question was already answered. Refresh the page.');
    // a re-recorded answer replaces the failed one
    if (turn.storageKey) await deleteRecording(turn.storageKey).catch(() => {});
    key = undefined;
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (error) {
    if (key) await deleteRecording(key).catch(() => {});
    return apiError(error);
  }
}
