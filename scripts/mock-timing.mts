// How long mock interview answers take, step by step: npm run mock:timing [-- days]
// "questionReady" is what the candidate waits for: from the end of the upload until the next question is on screen.
import 'dotenv/config';
import { Prisma } from '@prisma/client';
import { db } from '../lib/db';

const days = Number(process.argv[2]) || 7;
const since = new Date(Date.now() - days * 86400000);
const turns = await db.mockTurn.findMany({
  where: { answeredAt: { gte: since }, timing: { not: Prisma.DbNull } },
  select: { timing: true, index: true },
});
const rows = turns
  .map((t) => t.timing as Record<string, number | string> | null)
  .filter((t): t is Record<string, number | string> => !!t);

const STEPS: [string, string][] = [
  ['queue', 'waiting in the worker queue'],
  ['prepare', 'reading and converting the audio'],
  ['transcribe', 'local transcription and measurements (Whisper)'],
  ['followUp', 'writing the follow-up (fast: Gemini hears the audio)'],
  ['questionReady', '→ next question on screen (from upload)'],
  ['voice', 'generating the voice'],
  ['voiceReady', '→ voice ready (from upload)'],
  ['measure', 'fast: Whisper measurements afterwards'],
  ['debrief', 'writing the debrief'],
  ['debriefReady', '→ debrief ready (from upload)'],
  ['total', 'whole job in the worker'],
  ['answerSeconds', 'length of the answer itself'],
];
const pct = (v: number[], p: number) => v[Math.min(v.length - 1, Math.floor((p / 100) * v.length))];

console.log(`Mock interview timing, last ${days} days (seconds)\n`);
if (!rows.length)
  console.log('No timed answers yet. Run a mock interview with the worker on, then try again.');
for (const mode of ['local', 'fast']) {
  const group = rows.filter((r) => r.mode === mode);
  if (!group.length) continue;
  const fell = rows.filter((r) => r.fastFailed).length;
  console.log(
    `${mode === 'fast' ? 'Fast (MOCK_FAST_TRANSCRIBE=gemini)' : 'Local (Whisper first)'}: ${group.length} answers` +
      (mode === 'local' && fell ? `, ${fell} after the fast path failed` : ''),
  );
  console.log('  step'.padEnd(70) + 'median'.padStart(8) + 'p90'.padStart(8) + 'max'.padStart(8));
  for (const [key, label] of STEPS) {
    const v = group
      .map((r) => r[key])
      .filter((x): x is number => typeof x === 'number')
      .sort((a, b) => a - b);
    if (!v.length) continue;
    console.log(
      `  ${key} · ${label}`.padEnd(70) +
        pct(v, 50).toFixed(1).padStart(8) +
        pct(v, 90).toFixed(1).padStart(8) +
        v[v.length - 1].toFixed(1).padStart(8),
    );
  }
  console.log('');
}
await db.$disconnect();
