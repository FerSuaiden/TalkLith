import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { deleteRecording } from '@/lib/storage';
import { isPro } from '@/lib/entitlement';
import { reportForPlan } from '@/lib/report-access';
import type { Report } from '@/lib/schemas';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const session = await db.session.findFirst({
      where: { id, userId: user.id },
      select: {
        id: true,
        status: true,
        stage: true,
        error: true,
        report: true,
        exerciseId: true,
        duration: true,
        audioOnly: true,
        createdAt: true,
        expiresAt: true,
      },
    });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    return NextResponse.json(
      {
        ...session,
        report: session.report ? reportForPlan(session.report as Report, isPro(user)) : null,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const session = await db.session.findFirst({ where: { id, userId: user.id } });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    if (['uploading', 'queued', 'processing'].includes(session.status))
      throw new ApiError(409, 'Please wait for this analysis to finish before deleting it.');
    if (session.storageKey) await deleteRecording(session.storageKey);
    await db.session.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
