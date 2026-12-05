import { notFound, redirect } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { getPlan } from '@/lib/entitlement';
import { analysisReady } from '@/lib/config';
import { db } from '@/lib/db';
import { isReportV2 } from '@/lib/report';
import { customExercise } from '@/lib/custom-questions';
import { isEmailVerified } from '@/lib/email-verification';
import { Recorder } from '@/components/recorder';
export const metadata = { title: 'Your question' };

/** Practice one of the user's own questions (Pro). */
export default async function CustomQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  const question = await db.customQuestion.findFirst({ where: { id, userId: user.id } });
  if (!question) notFound();
  const plan = await getPlan(user);
  if (!plan.pro) redirect('/settings?upgrade=question#plan');
  const last = await db.session.findFirst({
    where: { userId: user.id, customQuestionId: id, status: { in: ['completed', 'partial'] } },
    orderBy: { createdAt: 'desc' },
    select: { report: true },
  });
  const focus = isReportV2(last?.report) ? { title: last.report.focus.title, drill: last.report.focus.drill } : null;
  return (
    <Recorder
      exercise={{
        ...customExercise(question),
        // the full question is shown right below, so the heading names what kind of question it is
        title: question.source === 'job_posting' ? 'A question for your job' : question.source === 'follow_up' ? 'Follow-up question' : 'Your question',
      }}
      analysisAvailable={analysisReady()}
      remaining={plan.left}
      focus={focus}
      pro
      emailVerified={isEmailVerified(user)}
      extraForm={{ customQuestionId: question.id }}
    />
  );
}
