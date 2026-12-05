import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError } from '@/lib/http';
import { readRecording, signedRecordingUrl } from '@/lib/storage';
import { mockInterviewEnabled } from '@/lib/mock-interview';
export const runtime = 'nodejs';
/** Owner-only playback of one mock interview answer (same retention as practice recordings). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; index: string }> },
) {
  try {
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    const { id, index } = await params;
    const turn = await db.mockTurn.findFirst({
      where: { index: Number(index), interview: { id, userId: user.id } },
      include: { interview: { select: { expiresAt: true } } },
    });
    if (!turn?.storageKey || !turn.mimeType || turn.interview.expiresAt <= new Date())
      throw new ApiError(404, 'This recording has expired or was deleted.');
    const session = { storageKey: turn.storageKey, mimeType: turn.mimeType };
    const signed = await signedRecordingUrl(session.storageKey);
    if (signed)
      return new Response(null, {
        status: 302,
        headers: { Location: signed, 'Cache-Control': 'private, no-store' },
      });
    const buffer = await readRecording(session.storageKey);
    const range = request.headers.get('range');
    const headers = {
      'Content-Type': session.mimeType,
      'Cache-Control': 'private, no-store',
      'Accept-Ranges': 'bytes',
      'Content-Disposition': 'inline',
    };
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match)
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${buffer.length}` },
        });
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), buffer.length - 1) : buffer.length - 1;
      if (start > end || start >= buffer.length)
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${buffer.length}` },
        });
      return new Response(new Uint8Array(buffer.subarray(start, end + 1)), {
        status: 206,
        headers: {
          ...headers,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${buffer.length}`,
        },
      });
    }
    return new Response(new Uint8Array(buffer), {
      headers: { ...headers, 'Content-Length': String(buffer.length) },
    });
  } catch (error) {
    return apiError(error);
  }
}
