import { NextResponse } from 'next/server';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { passwordSchema } from '@/lib/schemas';

/** Changes the password; every other session is signed out (the client signs in again with the new password). */
export async function PATCH(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await rateLimit('change-password:' + user.id, 5, 900);
    const { current, next } = z.object({ current: z.string().max(72), next: passwordSchema }).parse(await request.json());
    if (!(await compare(current, user.passwordHash))) throw new ApiError(403, 'Your current password did not match.');
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hash(next, 12), sessionVersion: { increment: 1 } } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
