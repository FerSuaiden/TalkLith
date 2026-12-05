import type { User, Prisma } from '@prisma/client';
import { db } from './db';
import { freeLimit, freeQuestionLimit, proLimit } from './config';
import { ApiError } from './http';
import { getExercise } from './exercises';
import { EXPLAIN_EXERCISE_ID, getBriefing } from './briefings';

/** A plan limit was reached; `reason` feeds the funnel events. */
export class LimitError extends ApiError {
  constructor(
    message: string,
    readonly reason: 'analyses' | 'question' | 'pro_exercise',
  ) {
    super(403, message);
  }
}
export const FREE_QUESTION_MESSAGE =
  'Your free practice covers one question, answered twice. Upgrade to Pro to practice any question.';

/** The question a session answers: an exercise, a Read & explain topic, or one of the user's own questions. */
export function questionKey(s: { exerciseId: string; briefing?: unknown; customQuestionId?: string | null }) {
  if (s.customQuestionId) return 'custom:' + s.customQuestionId;
  const b = s.briefing as { id?: string } | null | undefined;
  if (s.exerciseId === EXPLAIN_EXERCISE_ID) return 'explain:' + (b?.id ?? '');
  return s.exerciseId;
}
export function questionTitle(key: string) {
  if (key.startsWith('explain:')) return getBriefing(key.slice(8))?.title ?? 'Read & explain';
  return getExercise(key)?.title ?? 'Practice';
}
export function questionHref(key: string) {
  if (key.startsWith('explain:')) return '/explain?topic=' + key.slice(8);
  return '/practice/' + key;
}
/** Questions that used a free analysis (refunded attempts don't count). */
async function freeQuestionsUsed(userId: string, tx: Prisma.TransactionClient = db) {
  const rows = await tx.session.findMany({
    where: { userId, reserved: true, usageBucket: { period: 'free' } },
    orderBy: { createdAt: 'asc' },
    select: { exerciseId: true, briefing: true, customQuestionId: true },
  });
  return [...new Set(rows.map(questionKey))];
}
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
export type Plan = Awaited<ReturnType<typeof getPlan>>;
/** Usage plus, on the free plan, which question the free analyses are on. */
export async function getPlan(user: User) {
  const usage = await getUsage(user);
  const questions = usage.pro ? [] : await freeQuestionsUsed(user.id);
  return {
    ...usage,
    left: Math.max(0, usage.limit - usage.used),
    questions,
    questionLimit: usage.pro ? 0 : freeQuestionLimit(),
  };
}
/** Whether this plan may submit an analysis for the question (ignores the analysis count). */
export function canAnswer(plan: Pick<Plan, 'pro' | 'questions' | 'questionLimit'>, key: string) {
  return plan.pro || plan.questions.includes(key) || plan.questions.length < plan.questionLimit;
}
export async function reserveSession(
  userId: string,
  data: {
    exerciseId: string;
    mimeType: string;
    audioOnly: boolean;
    visual?: Prisma.InputJsonValue;
    briefing?: Prisma.InputJsonValue;
    customQuestionId?: string;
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
            throw new LimitError('This exercise is included with Pro. Choose a free exercise or upgrade.', 'pro_exercise');
          const bucket = await tx.usageBucket.upsert({
            where: { userId_period: { userId, period: a.period } },
            create: { userId, period: a.period },
            update: {},
          });
          if (bucket.used >= a.limit)
            throw new LimitError(
              a.pro
                ? 'You’ve used this month’s analyses. Your allowance renews with your next billing period.'
                : 'You’ve used your free analyses. Upgrade to keep practicing.',
              'analyses',
            );
          if (!a.pro) {
            const used = await freeQuestionsUsed(userId, tx);
            if (!canAnswer({ pro: false, questions: used, questionLimit: freeQuestionLimit() }, questionKey(data)))
              throw new LimitError(FREE_QUESTION_MESSAGE, 'question');
          }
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
