import { hash } from 'bcryptjs';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { registerSchema } from '@/lib/schemas';
import { rateLimit } from '@/lib/rate-limit';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { TERMS_VERSION } from '@/lib/legal';
import { track } from '@/lib/events';
import { cleanSource } from '@/lib/source';
import { emailReady } from '@/lib/email';
import { sendVerificationEmail } from '@/lib/email-verification';
import { alert } from '@/lib/alert';
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const data = registerSchema.parse(await request.json());
    await rateLimit('registration:global', 100, 3600);
    await rateLimit('registration:' + data.email, 3, 3600);
    if (await db.user.findUnique({ where: { email: data.email } }))
      throw new ApiError(409, 'An account with this email already exists. Please sign in.');
    const user = await db.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash: await hash(data.password, 12),
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
      },
    });
    // the client sends the first-touch source it stored on the landing page ("google", "utm:newsletter"...)
    await track('signup', user.id, { source: cleanSource(data.source) });
    if (emailReady())
      await sendVerificationEmail(user).catch((e) => alert('email', 'Confirmation email failed: ' + (e instanceof Error ? e.message : 'unknown')));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
