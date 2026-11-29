import { hash } from 'bcryptjs';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { registerSchema } from '@/lib/schemas';
import { rateLimit } from '@/lib/rate-limit';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { TERMS_VERSION } from '@/lib/legal';
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const data = registerSchema.parse(await request.json());
    await rateLimit('registration:global', 100, 3600);
    await rateLimit('registration:' + data.email, 3, 3600);
    if (await db.user.findUnique({ where: { email: data.email } }))
      throw new ApiError(409, 'An account with this email already exists. Please sign in.');
    await db.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash: await hash(data.password, 12),
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
      },
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
