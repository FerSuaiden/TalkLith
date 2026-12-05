import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { getExercise } from '@/lib/exercises';
import { isReportV2 } from '@/lib/report';
import { isPro } from '@/lib/entitlement';
import { customExercise, MAX_CUSTOM_QUESTIONS } from '@/lib/custom-questions';
import { followUpQuestion } from '@/analysis/questions';

export const runtime = 'nodejs';

/**
 * The follow-up an interviewer would most likely ask after this answer, grounded in a quote from it. Generated once
 * per report and kept in it. Pro users also get it saved as a question they can practice.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('follow-up:' + user.id, 15, 3600);
    const { id } = await params;
    const session = await db.session.findFirst({ where: { id, userId: user.id }, include: { customQuestion: true } });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    const report = session.report;
    const base = getExercise(session.exerciseId);
    if (!isReportV2(report) || !report.content || !base) throw new ApiError(409, 'Follow-up questions are available for answers with content feedback.');
    const pro = isPro(user);
    let followUp = report.followUp ?? null;
    if (!followUp) {
      const exercise = session.customQuestion ? customExercise(session.customQuestion) : base;
      const q = await followUpQuestion(report.transcript, exercise).catch(() => null);
      if (!q) throw new ApiError(422, 'We couldn’t find a good follow-up for this answer. Try again after your next attempt.');
      followUp = { ...q, questionId: null, createdAt: new Date().toISOString() };
    }
    if (pro && !followUp.questionId && (await db.customQuestion.count({ where: { userId: user.id } })) < MAX_CUSTOM_QUESTIONS) {
      const saved = await db.customQuestion.create({
        data: { userId: user.id, prompt: followUp.question, source: 'follow_up', context: session.customQuestion?.prompt ?? base.prompt },
      });
      followUp = { ...followUp, questionId: saved.id };
    }
    if (followUp !== report.followUp)
      await db.session.update({ where: { id }, data: { report: { ...report, followUp } as unknown as Prisma.InputJsonValue } });
    return NextResponse.json({ followUp, pro });
  } catch (error) {
    return apiError(error);
  }
}
