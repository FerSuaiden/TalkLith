import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { readRecording, storeRecording } from '@/lib/storage';
import { interviewerFor, mockInterviewEnabled } from '@/lib/mock-interview';
import { openingVoiceKey, synthesizeSpeech } from '@/lib/tts';
export const runtime = 'nodejs';

const read = (key: string) => readRecording(key).catch(() => null);

/**
 * The interviewer reading a question. Follow-ups were spoken by the worker when they were written. The opening
 * question is the same for everyone, so it's generated on the first request and cached. 404 means "no audio":
 * the browser then uses its own voice.
 */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string; index: string }> },
) {
  try {
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    const { id, index } = await params;
    const turn = await db.mockTurn.findFirst({
      where: { index: Number(index), interview: { id, userId: user.id } },
    });
    if (!turn) throw new ApiError(404, 'Not found.');
    let audio: Buffer | null = null;
    if (turn.index > 0) audio = turn.voiceKey ? await read(turn.voiceKey) : null;
    else {
      const key = openingVoiceKey(turn.question, interviewerFor(id).voice);
      audio = await read(key);
      if (!audio) {
        await rateLimit('mock-voice:' + user.id, 20, 3600);
        audio = await synthesizeSpeech(turn.question, interviewerFor(id).voice);
        // two requests at once both generate; the second write fails harmlessly (no overwrite)
        if (audio) await storeRecording(key, audio, 'audio/wav').catch(() => {});
      }
    }
    if (!audio) throw new ApiError(404, 'No recorded voice for this question.');
    return new Response(new Uint8Array(audio), {
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(audio.length),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
