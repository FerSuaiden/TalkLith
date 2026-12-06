import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import {
  interviewerFor,
  mockInterviewEnabled,
  mockQuestions,
  type MockReport,
} from '@/lib/mock-interview';
import { renderMockPdf } from '@/lib/pdf/mock-pdf';
import { fileName } from '@/lib/pdf/shared';
export const runtime = 'nodejs';

/** The mock interview debrief as a PDF file (owner only). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!mockInterviewEnabled(user)) throw new ApiError(404, 'Not found.');
    await rateLimit('pdf:' + user.id, 30, 3600);
    const { id } = await params;
    const interview = await db.mockInterview.findFirst({ where: { id, userId: user.id } });
    if (!interview) throw new ApiError(404, 'Mock interview not found.');
    if (interview.status !== 'completed' || !interview.report)
      throw new ApiError(409, 'The debrief isn’t ready yet.');
    const title =
      mockQuestions.find((e) => e.id === interview.exerciseId)?.title ?? 'Mock interview';
    const pdf = await renderMockPdf({
      title,
      interviewer: interviewerFor(interview.id).name,
      createdAt: interview.createdAt,
      report: interview.report as unknown as MockReport,
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName('mock interview ' + title, interview.createdAt)}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
