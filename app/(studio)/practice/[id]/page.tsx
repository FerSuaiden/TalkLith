import { notFound, redirect } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { getExercise } from '@/lib/exercises';
import { analysisReady } from '@/lib/config';
import { Recorder } from '@/components/recorder';
export const metadata = { title: 'Your practice session' };
export default async function ExercisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exercise = getExercise(id);
  if (!exercise) notFound();
  const user = await requirePageUser();
  const usage = await getUsage(user);
  if (!exercise.free && !usage.pro) redirect('/settings');
  return (
    <Recorder
      exercise={exercise}
      analysisAvailable={analysisReady()}
      remaining={Math.max(0, usage.limit - usage.used)}
    />
  );
}
