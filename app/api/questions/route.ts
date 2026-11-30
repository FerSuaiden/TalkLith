import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { isPro } from '@/lib/entitlement';
import { MAX_CUSTOM_QUESTIONS } from '@/lib/custom-questions';

const body = z.object({ prompt: z.string().trim().min(10).max(300) });

/** Adds a question the user wants to practice (Pro). */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!isPro(user)) throw new ApiError(403, 'Your own questions are included with Pro.');
    await rateLimit('questions:' + user.id, 30, 3600);
    const { prompt } = body.parse(await request.json());
    if ((await db.customQuestion.count({ where: { userId: user.id } })) >= MAX_CUSTOM_QUESTIONS)
      throw new ApiError(409, `You can keep up to ${MAX_CUSTOM_QUESTIONS} questions. Delete one to add another.`);
    const q = await db.customQuestion.create({ data: { userId: user.id, prompt: prompt.replace(/\s+/g, ' '), source: 'own' } });
    return NextResponse.json({ id: q.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
