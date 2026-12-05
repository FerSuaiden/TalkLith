import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { isPro } from '@/lib/entitlement';
import { analysisReady } from '@/lib/config';
import { MAX_CUSTOM_QUESTIONS } from '@/lib/custom-questions';
import { questionsFromPosting } from '@/analysis/questions';

export const runtime = 'nodejs';
const body = z.object({ posting: z.string().trim().min(200, 'Paste the full job posting (at least a few paragraphs).').max(15000) });

/**
 * Suggests the questions a hiring manager for this posting would likely ask and saves them (Pro).
 * The posting text is sent to the AI provider and not stored; only the questions and the role title are kept.
 */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!isPro(user)) throw new ApiError(403, 'Questions from a job posting are included with Pro.');
    if (!analysisReady()) throw new ApiError(503, 'AI feedback is not configured yet.');
    await rateLimit('posting:' + user.id, 6, 3600);
    const parsed = body.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? 'Paste the job posting.');
    const existing = await db.customQuestion.count({ where: { userId: user.id } });
    if (existing >= MAX_CUSTOM_QUESTIONS) throw new ApiError(409, `You can keep up to ${MAX_CUSTOM_QUESTIONS} questions. Delete some to add more.`);
    const result = await questionsFromPosting(parsed.data.posting).catch(() => null);
    if (!result || !result.questions.length)
      throw new ApiError(422, 'We couldn’t find enough in that text to suggest questions. Paste the full posting, including the responsibilities.');
    const context = [result.role, result.company].filter(Boolean).join(' · ') || null;
    const keep = result.questions.slice(0, MAX_CUSTOM_QUESTIONS - existing);
    await db.customQuestion.createMany({ data: keep.map((q) => ({ userId: user.id, prompt: q.question, source: 'job_posting', context })) });
    return NextResponse.json({ added: keep.length, role: result.role, company: result.company });
  } catch (error) {
    return apiError(error);
  }
}
