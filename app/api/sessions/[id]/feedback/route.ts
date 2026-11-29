import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

const body = z.object({
  target: z.string().regex(/^[a-z_]+(:[\w.-]+){0,2}$/).max(80),
  vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  context: z.record(z.string(), z.union([z.string().max(300), z.number(), z.boolean(), z.null()])).optional(),
});

/** Thumbs up / down on one part of a report; vote 0 removes it. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('vote:' + user.id, 300, 3600);
    const { id } = await params;
    const { target, vote, context } = body.parse(await request.json());
    const session = await db.session.findFirst({ where: { id, userId: user.id }, select: { id: true, analysisVersion: true } });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    if (vote === 0) await db.feedbackVote.deleteMany({ where: { sessionId: id, target } });
    else {
      const ctx = { ...(context ?? {}), analysisVersion: session.analysisVersion } as Prisma.InputJsonValue;
      await db.feedbackVote.upsert({
        where: { sessionId_target: { sessionId: id, target } },
        create: { sessionId: id, userId: user.id, target, vote, context: ctx },
        update: { vote, context: ctx },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
