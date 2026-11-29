import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { passwordSchema } from '@/lib/schemas';
import { resetPassword } from '@/lib/password-reset';

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { token, password } = z.object({ token: z.string().min(20).max(100), password: passwordSchema }).parse(await request.json());
    await rateLimit('password-reset-submit:' + token.slice(0, 12), 10, 3600);
    if (!(await resetPassword(token, password)))
      throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
