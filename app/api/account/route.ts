import { compare } from 'bcryptjs';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { categories } from '@/lib/exercises';
import { deleteRecording } from '@/lib/storage';
import { stripe } from '@/lib/billing';
import { rateLimit } from '@/lib/rate-limit';
export async function PATCH(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const data = z
      .object({
        weeklyGoal: z.number().int().min(1).max(7),
        focus: z.string().refine((v) => categories.slice(1).includes(v)),
      })
      .parse(await request.json());
    await db.user.update({ where: { id: user.id }, data });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('delete-account:' + user.id, 5, 900);
    const { password } = z.object({ password: z.string().max(72) }).parse(await request.json());
    if (!(await compare(password, user.passwordHash)))
      throw new ApiError(403, 'Your password did not match.');
    await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}))::text`;
        const latest = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
        const sessions = await tx.session.findMany({ where: { userId: user.id } });
        if (sessions.some((s) => ['processing', 'queued', 'uploading'].includes(s.status)))
          throw new ApiError(
            409,
            'Wait for your active analyses to finish before deleting your account.',
          );
        if (
          latest.subscriptionId &&
          !['canceled', 'incomplete_expired'].includes(latest.subscriptionStatus)
        ) {
          await stripe().subscriptions.cancel(latest.subscriptionId);
        }
        for (const session of sessions) {
          if (session.storageKey) await deleteRecording(session.storageKey);
        }
        // The same user lock as upload reservation prevents a new upload racing with erasure.
        await tx.session.deleteMany({ where: { userId: user.id } });
        await tx.user.delete({ where: { id: user.id } });
      },
      { timeout: 60000 },
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
