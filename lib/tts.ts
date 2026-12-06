import { createHash } from 'node:crypto';
import { assertBudget, recordUsage } from './llm-budget';

/** Storage key of the cached spoken opening question (same text and voice for every user, so generated once). */
export function openingVoiceKey(question: string, voice: string) {
  const h = createHash('sha256')
    .update('opening:' + voice + ':' + question)
    .digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}.wav`;
}

/**
 * The mock interviewer's voice: Gemini text-to-speech (needs GEMINI_API_KEY). Returns a WAV file (24 kHz mono 16-bit).
 * Any failure returns null and the browser's own voice is used instead, so speech never blocks the interview.
 *
 * TTS_MODEL overrides the model (default gemini-3.8-flash-lite-tts). Prices per 1M tokens: TTS_PRICE_INPUT_PER_M
 * (default 0.50) and TTS_PRICE_AUDIO_PER_M (default 12, the rate from January 2027; $6 before). Audio is about
 * 25 tokens per second, so a 10-second question costs about $0.003.
 */
export const ttsReady = () => !!process.env.GEMINI_API_KEY;

const price = (name: string, fallback: number) => {
  const raw = process.env[name]?.trim();
  const v = raw ? Number(raw) : NaN;
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};

/** RIFF header for raw PCM, in case the API returns headerless audio. */
function wavFromPcm(pcm: Buffer, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export async function synthesizeSpeech(text: string, voice: string): Promise<Buffer | null> {
  if (!ttsReady() || !text.trim()) return null;
  try {
    await assertBudget();
    const model = process.env.TTS_MODEL || 'gemini-3.8-flash-lite-tts';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': process.env.GEMINI_API_KEY!,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.slice(0, 600),
                  speech_metadata: {
                    style:
                      'a friendly, professional US hiring manager asking an interview question, natural pace',
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { voice } },
          },
        }),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const b64 = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData
      ?.data;
    if (!b64) return null;
    const audio = Buffer.from(b64, 'base64');
    const input = data.usageMetadata?.promptTokenCount ?? 0;
    const output =
      data.usageMetadata?.candidatesTokenCount ?? Math.round(((audio.length - 44) / 48000) * 25);
    await recordUsage(
      input,
      output,
      Math.ceil(
        input * price('TTS_PRICE_INPUT_PER_M', 0.5) + output * price('TTS_PRICE_AUDIO_PER_M', 12),
      ),
    );
    return audio.subarray(0, 4).toString() === 'RIFF' ? audio : wavFromPcm(audio);
  } catch {
    return null;
  }
}
