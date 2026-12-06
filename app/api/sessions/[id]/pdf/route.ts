import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiError, ApiError } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { isReportV2 } from '@/lib/report';
import { reportForPlan } from '@/lib/report-access';
import { getUsage } from '@/lib/entitlement';
import { comparison } from '@/lib/progress';
import { sessionLabel } from '@/lib/custom-questions';
import { previousAttempt } from '@/lib/previous-attempt';
import { renderSessionPdf } from '@/lib/pdf/session-pdf';
import { fileName } from '@/lib/pdf/shared';
export const runtime = 'nodejs';

/** The practice report as a PDF file (owner only; same content and plan rules as the report page). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await rateLimit('pdf:' + user.id, 30, 3600);
    const { id } = await params;
    const session = await db.session.findFirst({
      where: { id, userId: user.id },
      include: { customQuestion: true },
    });
    if (!session) throw new ApiError(404, 'Practice session not found.');
    if (!['completed', 'partial'].includes(session.status) || !isReportV2(session.report))
      throw new ApiError(409, 'This report isn’t ready to download yet.');
    const { pro } = await getUsage(user);
    const report = reportForPlan(session.report, pro);
    if (!isReportV2(report)) throw new ApiError(409, 'This report isn’t ready to download yet.');
    const previous = await previousAttempt(session);
    const previousReport = previous && isReportV2(previous.report) ? previous.report : null;
    const label = sessionLabel(session);
    const pdf = await renderSessionPdf({
      title: label.title,
      category: label.category,
      createdAt: session.createdAt,
      report,
      partial: session.status === 'partial',
      previous: previousReport,
      delta: previousReport ? comparison(report, previousReport) : null,
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName(label.title, session.createdAt)}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
