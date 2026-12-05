import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { analysisReady, retentionHours } from '@/lib/config';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { hasAcceptedTerms } from '@/lib/legal';
import { isEmailVerified } from '@/lib/email-verification';
import { rateLimit } from '@/lib/rate-limit';
import { db } from '@/lib/db';
import { mockInterviewEnabled, mockQuestions } from '@/lib/mock-interview';

/** Starts a mock interview with one of the interview questions (feature-flagged; uses no analysis credits). */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    await rateLimit('mock-start:' + user.id, 10, 3600);
    if (!analysisReady()) throw new ApiError(503, 'AI analysis is not configured yet.');
    if (!hasAcceptedTerms(user))
      throw new ApiError(
        403,
        'Please review and accept the updated Terms and Privacy Notice to continue.',
      );
    if (!isEmailVerified(user))
      throw new ApiError(403, `Confirm your email first: open the link we sent to ${user.email}.`);
    const { exerciseId } = z.object({ exerciseId: z.string() }).parse(await request.json());
    const exercise = mockQuestions.find((e) => e.id === exerciseId);
    if (!exercise) throw new ApiError(400, 'Choose one of the interview questions.');
    const interview = await db.mockInterview.create({
      data: {
        userId: user.id,
        exerciseId: exercise.id,
        prompt: exercise.prompt,
        expiresAt: new Date(Date.now() + retentionHours() * 3600000),
        turns: { create: { index: 0, question: exercise.prompt } },
      },
    });
    return NextResponse.json({ id: interview.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
