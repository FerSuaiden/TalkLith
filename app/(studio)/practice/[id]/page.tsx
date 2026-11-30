import { notFound, redirect } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { canAnswer, getPlan } from '@/lib/entitlement';
import { FreeGate } from '@/components/free-gate';
import { isEmailVerified } from '@/lib/email-verification';
import { track } from '@/lib/events';
import { getExercise } from '@/lib/exercises';
import { analysisReady } from '@/lib/config';
import { Recorder } from '@/components/recorder';
import { db } from '@/lib/db';
import { isReportV2 } from '@/lib/report';
import { EXPLAIN_EXERCISE_ID } from '@/lib/briefings';
export const metadata = { title: 'Your practice session' };
export default async function ExercisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exercise = getExercise(id);
  if (!exercise) notFound();
  if (exercise.id === EXPLAIN_EXERCISE_ID) redirect('/explain');
  if (exercise.hidden) redirect('/practice');
  const user = await requirePageUser();
  const usage = await getPlan(user);
  if (!exercise.free && !usage.pro) redirect('/settings?upgrade=exercise#plan');
  if (!canAnswer(usage, exercise.id)) {
    await track('gate_view', user.id, { question: exercise.id });
    return <FreeGate plan={usage} />;
  }
  // deliberate practice: remind the speaker what their last attempt at this exercise asked them to work on
  const last = await db.session.findFirst({
    where: { userId: user.id, exerciseId: exercise.id, status: { in: ['completed', 'partial'] } },
    orderBy: { createdAt: 'desc' },
    select: { report: true },
  });
  const focus = isReportV2(last?.report) ? { title: last.report.focus.title, drill: last.report.focus.drill } : null;
  return (
    <Recorder
      exercise={exercise}
      analysisAvailable={analysisReady()}
      remaining={usage.left}
      focus={focus}
      pro={usage.pro}
      emailVerified={isEmailVerified(user)}
    />
  );
}
