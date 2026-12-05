import Link from 'next/link';
import { ArrowRight, ChartNoAxesCombined } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { isPro } from '@/lib/entitlement';
import { practiceStats } from '@/lib/progress';
import { isReportV2 } from '@/lib/report';
import { PageHeading, ProgressTabs } from '@/components/ui';
import { ProgressCharts } from '@/components/progress-charts';
import { sessionLabel } from '@/lib/custom-questions';
export const metadata = { title: 'Progress' };
export default async function ProgressPage() {
  const user = await requirePageUser();
  const pro = isPro(user);
  const sessions = await db.session.findMany({
    where: { userId: user.id, status: { in: ['completed', 'partial'] } },
    orderBy: { createdAt: 'asc' },
    include: { customQuestion: { select: { id: true, prompt: true } } },
  });
  const stats = practiceStats(sessions);
  return (
    <>
      <PageHeading title="Progress" description="How your answers change when you practice the same question again." />
      <ProgressTabs active="trends" />
      <div className="progress-summary">
        {[
          { label: 'Analyses completed', value: String(stats.completed) },
          { label: 'Time practiced', value: stats.minutes + ' min' },
          { label: 'Current streak', value: stats.streak + (stats.streak === 1 ? ' day' : ' days') },
        ].map(({ label, value }) => (
          <div className="stat-card" key={label}>
            <div>
              <span>{label}</span>
            </div>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {pro ? (
        <ProgressCharts
          points={sessions.flatMap((s) => {
            const r = s.report;
            if (!isReportV2(r)) return [];
            const applicable = r.content?.checks.filter((c) => c.status !== 'not_applicable') ?? [];
            return [
              {
                id: s.id,
                // trends compare attempts at the same question (all Read & explain topics together)
                exerciseId: s.customQuestion ? 'custom:' + s.customQuestion.id : s.exerciseId,
                title: s.customQuestion ? sessionLabel(s).title : s.exerciseId === 'read-and-explain' ? 'Read & explain (all topics)' : sessionLabel(s).title,
                href: s.customQuestion ? '/practice/q/' + s.customQuestion.id : s.exerciseId === 'read-and-explain' ? '/explain' : '/practice/' + s.exerciseId,
                date: s.createdAt.toISOString(),
                pace: r.delivery.wpm,
                fillers: r.delivery.fillersPerMin,
                pitch: r.delivery.pitchSd,
                checks: applicable.length
                  ? Math.round((applicable.filter((c) => c.status === 'pass' || c.status === 'partial').length / applicable.length) * 100)
                  : null,
                version: r.version,
              },
            ];
          })}
        />
      ) : (
        <section className="pro-feature-panel">
          <ChartNoAxesCombined size={38} strokeWidth={1} />
          <h2>See your trends with Pro</h2>
          <p>
            Track filler words, pace, voice variety and content checks across every attempt at the same question, so you can see
            what actually improved.
          </p>
          <Link href="/settings#plan" className="button primary small">
            Upgrade to Pro · $19.99/mo
            <ArrowRight size={15} />
          </Link>
        </section>
      )}
    </>
  );
}
