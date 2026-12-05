import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { getExercise } from '@/lib/exercises';
import { isReportV2 } from '@/lib/report';
import { personalRewrite } from '@/analysis/coach';

export const runtime = 'nodejs';
const bodySchema = z.object({ answers: z.array(z.string().trim().max(400)).min(1).max(3) });

/**
 * Rewrites the answer with facts the speaker supplies (answers to the report's fact questions).
 * The result is only labelled as the speaker's improved answer when the claim check finds nothing invented.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('rewrite:' + user.id, 10, 3600);
    const { id } = await params;
    const { answers } = bodySchema.parse(await request.json());
    if (!answers.some((a) => a.length > 0)) throw new ApiError(400, 'Add at least one answer.');
    const session = await db.session.findFirst({ where: { id, userId: user.id } });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    const report = session.report;
    const exercise = getExercise(session.exerciseId);
    if (!isReportV2(report) || !report.content || !report.content.factQuestions.length || !exercise)
      throw new ApiError(409, 'This report has no rewrite questions.');
    const { rewrite, unsupportedClaims } = await personalRewrite(report.transcript, exercise, report.content, answers);
    if (unsupportedClaims.length)
      throw new ApiError(422, 'We couldn’t write a version that uses only what you told us. Try adding more detail to your answers.');
    const personal = { answers, rewrite, createdAt: new Date().toISOString() };
    const updated = { ...report, content: { ...report.content, personalRewrite: personal } };
    await db.session.update({ where: { id }, data: { report: updated as unknown as Prisma.InputJsonValue } });
    return NextResponse.json({ personalRewrite: personal });
  } catch (error) {
    return apiError(error);
  }
}
