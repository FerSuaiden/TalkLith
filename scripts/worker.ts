import { RecordingError } from '../analysis/errors';
import 'dotenv/config';
import { db } from '../lib/db';
import { failSession } from '../lib/entitlement';
import { deleteRecording } from '../lib/storage';
import { processSession } from '../analysis/pipeline';
import { processMockTurn } from '../analysis/mock-interview';
import { stopAudioFeatures } from '../analysis/audio-features';
import { track } from '../lib/events';
import { alert } from '../lib/alert';

/** Lets /api/health see that a worker is alive. */
async function heartbeat() {
  const at = new Date();
  await db.heartbeat.upsert({ where: { name: 'worker' }, create: { name: 'worker', at }, update: { at } });
}
let stopping = false;
const once = process.argv.includes('--once');
process.on('SIGINT', () => {
  stopping = true;
});
process.on('SIGTERM', () => {
  stopping = true;
});
async function cleanup() {
  const stale = await db.session.findMany({
    where: {
      OR: [
        { status: 'processing', leaseAt: { lt: new Date(Date.now() - 15 * 60000) } },
        { status: 'uploading', createdAt: { lt: new Date(Date.now() - 15 * 60000) } },
      ],
    },
  });
  for (const session of stale)
    await failSession(
      session.id,
      'Processing was interrupted. Your analysis credit was returned. Please try again.',
    );
  const expired = await db.session.findMany({
    where: {
      expiresAt: { lt: new Date() },
      storageKey: { not: null },
      status: { notIn: ['processing', 'uploading'] },
    },
  });
  for (const session of expired) {
    try {
      await deleteRecording(session.storageKey!);
      await db.session.update({ where: { id: session.id }, data: { storageKey: null } });
    } catch {
      console.error('Recording retention cleanup failed:', session.id);
    }
  }
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 3600000) } } });
  // mock interviews: an interrupted answer can be recorded again; recordings follow the same retention
  await db.mockTurn.updateMany({
    where: { status: 'processing', leaseAt: { lt: new Date(Date.now() - 15 * 60000) } },
    data: { status: 'failed', error: 'Processing was interrupted. Please answer again.' },
  });
  // the answer and the spoken follow-up (it can quote the answer) go together; the shared opening audio stays
  const expiredTurns = await db.mockTurn.findMany({
    where: {
      OR: [{ storageKey: { not: null } }, { voiceKey: { not: null } }],
      status: { not: 'processing' },
      interview: { expiresAt: { lt: new Date() } },
    },
  });
  for (const t of expiredTurns) {
    try {
      if (t.storageKey) await deleteRecording(t.storageKey);
      if (t.voiceKey) await deleteRecording(t.voiceKey);
      await db.mockTurn.update({ where: { id: t.id }, data: { storageKey: null, voiceKey: null } });
    } catch {
      console.error('Mock recording retention cleanup failed:', t.id);
    }
  }
}

/** One queued mock interview answer, if any. */
async function runMockTurn() {
  const turn = await db.mockTurn.findFirst({ where: { status: 'queued' }, orderBy: { answeredAt: 'asc' } });
  if (!turn) return false;
  const claim = await db.mockTurn.updateMany({
    where: { id: turn.id, status: 'queued' },
    data: { status: 'processing', leaseAt: new Date() },
  });
  if (!claim.count) return true;
  try {
    await processMockTurn(turn.id);
  } catch (error) {
    await db.mockTurn.update({
      where: { id: turn.id },
      data: {
        status: 'failed',
        error: error instanceof RecordingError ? error.message : 'We couldn’t process this answer. Please answer again.',
      },
    });
    console.error('Mock interview turn failed:', turn.id, error instanceof Error ? error.name : 'UnknownError');
    if (!(error instanceof RecordingError))
      await alert('analysis_failed', `Mock turn ${turn.id} failed with ${error instanceof Error ? error.name + ': ' + error.message.slice(0, 200) : 'UnknownError'}.`);
  }
  return true;
}
async function main() {
  console.log('Talklith worker started.');
  let cleaned = 0;
  let beat = 0;
  let connectionErrors = 0;
  while (!stopping) {
    try {
      if (Date.now() - beat > 30000) {
        await heartbeat();
        beat = Date.now();
      }
      if (Date.now() - cleaned > 60000) {
        await cleanup();
        cleaned = Date.now();
      }
      connectionErrors = 0;
      // a mock interview answer has someone waiting for the next question, so it goes before practice analyses
      if (await runMockTurn()) {
        if (once) break;
        continue;
      }
      const next = await db.session.findFirst({
        where: { status: 'queued' },
        orderBy: { createdAt: 'asc' },
      });
      if (!next) {
        if (once) break;
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      const claim = await db.session.updateMany({
        where: { id: next.id, status: 'queued' },
        data: { status: 'processing', stage: 'Starting analysis', leaseAt: new Date() },
      });
      if (!claim.count) continue;
      try {
        await processSession(next.id);
        const done = await db.session.findUnique({ where: { id: next.id }, select: { status: true, completedAt: true, createdAt: true } });
        await track('analysis_completed', next.userId, {
          status: done?.status ?? 'unknown',
          seconds: done?.completedAt ? Math.round((done.completedAt.getTime() - done.createdAt.getTime()) / 1000) : null,
        });
      } catch (error) {
        const message =
          error instanceof RecordingError
            ? error.message
            : 'We couldn’t finish this analysis. Your credit was returned. Please check your recording or try again later.';
        await failSession(next.id, message);
        if (next.storageKey) {
          await deleteRecording(next.storageKey);
          await db.session.updateMany({
            where: { id: next.id, status: 'failed' },
            data: { storageKey: null },
          });
        }
        console.error(
          'Analysis failed:',
          next.id,
          error instanceof Error ? error.name : 'UnknownError',
        );
        await track('analysis_failed', next.userId, { reason: error instanceof RecordingError ? 'recording' : 'system' });
        // a bad recording is the user's to fix; anything else is ours
        if (!(error instanceof RecordingError))
          await alert('analysis_failed', `Session ${next.id} failed with ${error instanceof Error ? error.name + ': ' + error.message.slice(0, 200) : 'UnknownError'}.`);
      }
      if (once) break;
    } catch {
      console.error('Worker connection failed. Retrying shortly.');
      if (++connectionErrors === 3) await alert('worker', 'The worker cannot reach the database (3 attempts in a row).');
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  stopAudioFeatures();
  await db.$disconnect();
}
main().catch(() => {
  console.error('Worker stopped unexpectedly.');
  process.exitCode = 1;
});
