import { notFound } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { getExercise } from '@/lib/exercises';
import { getUsage } from '@/lib/entitlement';
import { reportForPlan } from '@/lib/report-access';
import { SessionFeedback } from '@/components/session-feedback';
import { customExercise } from '@/lib/custom-questions';
export const metadata = { title: 'Your feedback' };
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const session = await db.session.findFirst({ where: { id, userId: user.id }, include: { customQuestion: true } });
  if (!session) notFound();
  const base = getExercise(session.exerciseId);
  if (!base) notFound();
  const exercise = session.customQuestion ? customExercise(session.customQuestion) : base;
  // where "answer it again" goes: the same question (own questions live at /practice/q/:id)
  const practiceHref = session.customQuestion ? '/practice/q/' + session.customQuestion.id : session.exerciseId === 'your-question' ? '/practice' : '/practice/' + base.id;
  const usage = await getUsage(user);
  const pro = usage.pro;
  // the previous attempt at the same exercise drives the "did you fix last time's focus?" comparison (all plans)
  const previous = await db.session.findFirst({
    where: {
      userId: user.id,
      exerciseId: session.exerciseId,
      customQuestionId: session.customQuestionId,
      // Read & explain: compare with the last attempt at the same topic
      ...(session.briefing ? { briefing: { path: ['id'], equals: (session.briefing as { id: string }).id } } : {}),
      status: { in: ['completed', 'partial'] },
      analysisVersion: session.analysisVersion,
      createdAt: { lt: session.createdAt },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, report: true, createdAt: true },
  });
  const votes = await db.feedbackVote.findMany({ where: { sessionId: session.id }, select: { target: true, vote: true } });
  return (
    <SessionFeedback
      votes={Object.fromEntries(votes.map((v) => [v.target, v.vote]))}
      pro={pro}
      remaining={Math.max(0, usage.limit - usage.used)}
      exercise={exercise}
      initial={{
        id: session.id,
        status: session.status,
        stage: session.stage,
        audioOnly: session.audioOnly,
        error: session.error,
        report: session.report ? reportForPlan(session.report, pro) : null,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      }}
      previous={previous?.report ?? null}
      previousId={previous?.id ?? null}
      previousAt={previous?.createdAt.toISOString() ?? null}
      practiceHref={practiceHref}
    />
  );
}
