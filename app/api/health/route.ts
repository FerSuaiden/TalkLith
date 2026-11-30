import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

/**
 * Uptime check for an external monitor (for example UptimeRobot, every 5 minutes). 200 when the database answers,
 * the analysis worker checked in within 3 minutes and no recording has waited more than 10 minutes; 503 otherwise.
 * Only booleans and counts are returned.
 */
export const dynamic = 'force-dynamic';
export async function GET() {
  const checks = { database: false, worker: false, queue: false };
  let waiting = 0;
  try {
    await db.$queryRaw`SELECT 1`;
    checks.database = true;
    const beat = await db.heartbeat.findUnique({ where: { name: 'worker' } });
    checks.worker = !!beat && Date.now() - beat.at.getTime() < 3 * 60000;
    waiting = await db.session.count({ where: { status: 'queued' } });
    const stuck = await db.session.count({ where: { status: 'queued', createdAt: { lt: new Date(Date.now() - 10 * 60000) } } });
    checks.queue = stuck === 0;
  } catch {
    /* reported as failed checks */
  }
  const ok = checks.database && checks.worker && checks.queue;
  return NextResponse.json({ ok, checks, waiting }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
