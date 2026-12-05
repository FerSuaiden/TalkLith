import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError, sameOrigin } from '@/lib/http';

/** Deletes one of the user's questions; past sessions keep their reports. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const { count } = await db.customQuestion.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new ApiError(404, 'Question not found.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
