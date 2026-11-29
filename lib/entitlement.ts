import type { User, Prisma } from '@prisma/client';
import { db } from './db';
import { freeLimit, proLimit } from './config';
import { ApiError } from './http';
import { getExercise } from './exercises';
export function isPro(
  user: Pick<User, 'subscriptionStatus' | 'periodStart' | 'periodEnd'>,
  now = new Date(),
) {
  return (
    user.subscriptionStatus === 'active' &&
    !!user.periodStart &&
    user.periodStart <= now &&
    !!user.periodEnd &&
    user.periodEnd > now
  );
}
export function allowance(user: User) {
  const pro = isPro(user);
  return {
    pro,
    limit: pro ? proLimit() : freeLimit(),
    period: pro ? 'pro:' + user.periodStart!.toISOString() : 'free',
  };
}
export async function getUsage(user: User) {
  const a = allowance(user);
  const bucket = await db.usageBucket.findUnique({
    where: { userId_period: { userId: user.id, period: a.period } },
  });
  return { ...a, used: bucket?.used || 0 };
}
export async function reserveSession(
  userId: string,
  data: {
    exerciseId: string;
    mimeType: string;
    audioOnly: boolean;
    visual?: Prisma.InputJsonValue;
    briefing?: Prisma.InputJsonValue;
    consentAt?: Date;
    expiresAt: Date;
    storageKey: string;
  },
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))::text`;
          const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
          const a = allowance(user);
          const exercise = getExercise(data.exerciseId);
          if (!exercise) throw new ApiError(400, 'Choose a valid exercise.');
          if (!exercise.free && !a.pro)
            throw new ApiError(
              403,
              'This exercise is included with Pro. Choose a free exercise or upgrade.',
            );
          const bucket = await tx.usageBucket.upsert({
            where: { userId_period: { userId, period: a.period } },
            create: { userId, period: a.period },
            update: {},
          });
          if (bucket.used >= a.limit)
            throw new ApiError(
              403,
              a.pro
                ? 'You’ve used this month’s analyses. Your allowance renews with your next billing period.'
                : 'You’ve used your complimentary analyses. Upgrade to keep practicing.',
            );
          await tx.usageBucket.update({
            where: { id: bucket.id },
            data: { used: { increment: 1 } },
          });
          return tx.session.create({ data: { ...data, userId, usageBucketId: bucket.id } });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if ((error as { code?: string }).code === 'P2034' && attempt < 2) continue;
      throw error;
    }
  }
  throw new ApiError(503, 'Please try again.');
}
export async function failSession(id: string, message: string) {
  await db.$transaction(async (tx) => {
    const session = await tx.session.findUnique({ where: { id } });
    if (!session) return;
    const changed = await tx.session.updateMany({
      where: { id, reserved: true, status: { notIn: ['completed', 'partial'] } },
      data: { status: 'failed', stage: 'Analysis stopped', error: message, reserved: false },
    });
    if (changed.count)
      await tx.usageBucket.update({
        where: { id: session.usageBucketId },
        data: { used: { decrement: 1 } },
      });
  });
}
