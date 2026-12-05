import { requirePageUser } from '@/lib/auth';
import { canAnswer, getPlan } from '@/lib/entitlement';
import { FreeGate } from '@/components/free-gate';
import { isEmailVerified } from '@/lib/email-verification';
import { track } from '@/lib/events';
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
  const usage = await getPlan(user);
  if (briefing) {
    // a Read & explain topic is one question on the free plan, so its retry stays open
    if (!canAnswer(usage, 'explain:' + briefing.id)) {
      await track('gate_view', user.id, { question: 'explain:' + briefing.id });
      return <FreeGate plan={usage} what="topic" />;
    }
    const a: BriefingAudience = AUDIENCES.some((x) => x.id === audience) ? (audience as BriefingAudience) : 'general';
    return (
      <ExplainSession
        briefing={briefing}
        audience={a}
        exercise={exercise}
        analysisAvailable={analysisReady()}
        remaining={usage.left}
        pro={usage.pro}
        emailVerified={isEmailVerified(user)}
      />
    );
  }
  if (!usage.pro && usage.questions.length >= usage.questionLimit) {
    await track('gate_view', user.id, { question: 'explain' });
    return <FreeGate plan={usage} what="topic" />;
  }
  // only titles and teasers go to the browser for the spinner; the reading is loaded when the topic is chosen
  return <ExplainSpinner topics={briefings.map(({ id, title, track, kicker, words }) => ({ id, title, track, kicker, words }))} />;
}
