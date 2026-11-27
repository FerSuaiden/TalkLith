import { notFound } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { getExercise } from '@/lib/exercises';
import { isPro } from '@/lib/entitlement';
import { reportForPlan } from '@/lib/report-access';
import type { Report } from '@/lib/schemas';
import { SessionFeedback } from '@/components/session-feedback';
export const metadata = { title: 'Your feedback' };
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const session = await db.session.findFirst({ where: { id, userId: user.id } });
  if (!session) notFound();
  const exercise = getExercise(session.exerciseId);
  if (!exercise) notFound();
  const pro = isPro(user);
  const previous = pro
    ? await db.session.findFirst({
        where: {
          userId: user.id,
          exerciseId: session.exerciseId,
          status: 'completed',
          analysisVersion: session.analysisVersion,
          createdAt: { lt: session.createdAt },
        },
        orderBy: { createdAt: 'desc' },
      })
    : null;
  return (
    <SessionFeedback
      pro={pro}
      exercise={exercise}
      initial={{
        id: session.id,
        status: session.status,
        stage: session.stage,
        audioOnly: session.audioOnly,
        error: session.error,
        report: session.report ? reportForPlan(session.report as Report, pro) : null,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      }}
      previous={previous?.report as Report | null}
    />
  );
}
