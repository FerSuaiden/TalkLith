import { createHash } from 'node:crypto';
import { db } from './db';

/**
 * Operational alerts. Always logged; also posted to ALERT_WEBHOOK_URL when set (a Slack or Discord incoming webhook:
 * the body carries both `text` and `content`). At most one message per kind every 15 minutes. Never throws, and never
 * includes user content (transcripts, emails), only what failed.
 */
export async function alert(kind: string, message: string) {
  console.error(`[alert] ${kind}: ${message}`);
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    if (!(await firstInWindow('alert:' + kind, 900))) return;
    const text = `Talklith ${process.env.NODE_ENV === 'production' ? '' : '(dev) '}${kind}: ${message}`.slice(0, 1500);
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    /* alerting is best effort */
  }
}

/** True for the first call with this key in each window (shared across processes through the database). */
export async function firstInWindow(key: string, windowSeconds: number) {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const hashed = createHash('sha256').update(key + ':' + bucket).digest('hex');
  const row = await db.rateLimit.upsert({
    where: { key: hashed },
    create: { key: hashed, resetAt: new Date((bucket + 1) * windowSeconds * 1000) },
    update: { count: { increment: 1 } },
  });
  return row.count === 1;
}
