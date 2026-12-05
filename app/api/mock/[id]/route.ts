import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/http';
import { db } from '@/lib/db';
import { mockInterviewEnabled, mockView } from '@/lib/mock-interview';

/** Owner-only state of a mock interview, polled while the next question or the debrief is being prepared. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    const { id } = await params;
    const interview = await db.mockInterview.findFirst({
      where: { id, userId: user.id },
      include: { turns: true },
    });
    if (!interview) throw new ApiError(404, 'Mock interview not found.');
    return NextResponse.json(mockView(interview), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return apiError(error);
  }
}
