import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { TERMS_VERSION } from '@/lib/legal';

/** Records acceptance of the current Terms and Privacy Notice (re-acceptance after a policy update). */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const { version } = z.object({ version: z.string() }).parse(await request.json());
    if (version !== TERMS_VERSION) throw new ApiError(409, 'The terms changed again. Refresh the page and review them.');
    await db.user.update({ where: { id: user.id }, data: { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
