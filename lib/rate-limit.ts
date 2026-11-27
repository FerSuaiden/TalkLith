import { createHash } from 'node:crypto';
import { db } from './db';
import { ApiError } from './http';
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  const bucket = Math.floor(now / (windowSeconds * 1000));
  const hashed = createHash('sha256')
    .update(key + ':' + bucket)
    .digest('hex');
  const row = await db.rateLimit.upsert({
    where: { key: hashed },
    create: { key: hashed, resetAt: new Date((bucket + 1) * windowSeconds * 1000) },
    update: { count: { increment: 1 } },
  });
  if (row.count > limit)
    throw new ApiError(429, 'Too many attempts. Please wait a few minutes and try again.');
}
