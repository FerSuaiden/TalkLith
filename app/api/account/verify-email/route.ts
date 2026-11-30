import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { apiError, ApiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { isEmailVerified, sendVerificationEmail, verificationRequired } from '@/lib/email-verification';

/** Sends the confirmation link again. */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!verificationRequired() || isEmailVerified(user)) return NextResponse.json({ ok: true, verified: true });
    await rateLimit('verify-email:' + user.id, 4, 3600);
    try {
      await sendVerificationEmail(user);
    } catch {
      throw new ApiError(502, 'We couldn’t send the email right now. Please try again in a few minutes.');
    }
    return NextResponse.json({ ok: true, verified: false });
  } catch (error) {
    return apiError(error);
  }
}
