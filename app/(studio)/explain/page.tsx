import { requirePageUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { getExercise } from '@/lib/exercises';
import { analysisReady } from '@/lib/config';
import { AUDIENCES, EXPLAIN_EXERCISE_ID, briefings, getBriefing, type BriefingAudience } from '@/lib/briefings';
import { ExplainSession, ExplainSpinner } from '@/components/explain';
export const metadata = { title: 'Read & explain' };

export default async function ExplainPage({ searchParams }: { searchParams: Promise<{ topic?: string; audience?: string }> }) {
  const user = await requirePageUser();
  const { topic, audience } = await searchParams;
  const briefing = getBriefing(topic);
  const exercise = getExercise(EXPLAIN_EXERCISE_ID)!;
  if (briefing) {
    const usage = await getUsage(user);
    const a: BriefingAudience = AUDIENCES.some((x) => x.id === audience) ? (audience as BriefingAudience) : 'friend';
    return (
      <ExplainSession
        briefing={briefing}
        audience={a}
        exercise={exercise}
        analysisAvailable={analysisReady()}
        remaining={Math.max(0, usage.limit - usage.used)}
        pro={usage.pro}
      />
    );
  }
  // only titles and teasers go to the browser for the spinner; the reading is loaded when the topic is chosen
  return <ExplainSpinner topics={briefings.map(({ id, title, track, kicker, words }) => ({ id, title, track, kicker, words }))} />;
}
