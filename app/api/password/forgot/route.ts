import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { requestPasswordReset } from '@/lib/password-reset';

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { email } = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) }).parse(await request.json());
    await rateLimit('password-reset:global', 200, 3600);
    await rateLimit('password-reset:' + email, 3, 3600);
    await requestPasswordReset(email);
    // same answer whether or not the account exists
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
