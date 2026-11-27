import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  CalendarDays,
  Check,
  Clock3,
  Compass,
  Flame,
  Focus,
  Play,
  Sparkles,
} from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { exercises, getExercise } from '@/lib/exercises';
import { getUsage } from '@/lib/entitlement';
import { practiceStats } from '@/lib/progress';
import { isReportV2 } from '@/lib/report';
import { PageHeading, EmptyState, categoryIcons, formatDuration } from '@/components/ui';
export const metadata = { title: 'Your practice' };
export default async function Dashboard() {
  const user = await requirePageUser();
  const [sessions, usage] = await Promise.all([
    db.session.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } }),
    getUsage(user),
  ]);
  const completed = sessions.filter((s) => ['completed', 'partial'].includes(s.status));
  const stats = practiceStats(completed);
  const recommendation =
    exercises.find((e) => e.category === user.focus && (e.free || usage.pro)) || exercises[0];
  const recentReport = completed[0]?.report;
  // the single focus from the latest report: what to work on in the next attempt
  const focuses = isReportV2(recentReport) ? [{ title: recentReport.focus.title, practice: recentReport.focus.drill }] : [];
  return (
    <>
      <PageHeading
        eyebrow="YOUR PERSONAL PRACTICE SPACE"
        title={`A little practice, ${user.name.split(' ')[0]}.`}
        description="The next conversation starts with what you practice today."
        action={
          <Link href="/practice" className="button primary small">
            Start a session <ArrowUpRight size={16} />
          </Link>
        }
      />
      <div className="dashboard-top">
        <section className="daily-card">
          <div className="daily-heading">
            <span>
              <Sparkles size={14} />
              YOUR NEXT GOOD STEP
            </span>
            <span className="tag">{recommendation.level}</span>
          </div>
          <div className="daily-content">
            <span className="daily-category">{recommendation.category}</span>
            <h2>{recommendation.title}.</h2>
            <p>{recommendation.prompt}</p>
            <div className="daily-meta">
              <span>
                <Clock3 size={13} />
                {Math.round((recommendation.seconds / 60) * 10) / 10} min response
              </span>
              <span>
                <Focus size={13} />
                {recommendation.framework}
              </span>
            </div>
            <Link href={'/practice/' + recommendation.id} className="button primary small">
              Let’s practice <ArrowRight size={16} />
            </Link>
          </div>
          <div className="daily-art" aria-hidden="true">
            {[28, 48, 84, 130, 174, 130, 84, 48, 28].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </div>
        </section>
        <section className="weekly-card">
          <div className="card-title">
            <span>
              <CalendarDays size={15} />
              This week’s intention
            </span>
            <Link href="/settings" aria-label="Edit weekly goal">
              Edit <ArrowUpRight size={12} />
            </Link>
          </div>
          <div className="weekly-number">
            {stats.weekly}
            <span>/ {user.weeklyGoal} sessions</span>
          </div>
          <p>
            {stats.weekly >= user.weeklyGoal
              ? 'You made time for your voice this week.'
              : stats.weekly
                ? 'Keep making space for your practice.'
                : 'A few minutes is a good place to start.'}
          </p>
          <div className="weekly-segments">
            {Array.from({ length: user.weeklyGoal }, (_, i) => (
              <i className={i < stats.weekly ? 'filled' : ''} key={i} />
            ))}
          </div>
          <div className="weekly-foot">
            <Flame size={15} />
            {stats.streak} day practice streak<span>UTC days</span>
          </div>
        </section>
      </div>
      <div className="stat-grid">
        {[
          {
            icon: AudioLines,
            label: 'Completed sessions',
            value: stats.completed,
            suffix: '',
            note: 'Your practice, so far',
          },
          {
            icon: Clock3,
            label: 'Time invested',
            value: stats.minutes,
            suffix: 'min',
            note: 'Time spent in completed recordings',
          },
          {
            icon: CalendarDays,
            label: 'Practice days',
            value: stats.days,
            suffix: '',
            note: 'Days you showed up (UTC)',
          },
          {
            icon: Compass,
            label: 'Next milestone',
            value: Math.min(5, stats.completed),
            suffix: '/ 5',
            note:
              stats.completed >= 5
                ? 'First five sessions completed'
                : 'Five sessions to build your foundation',
          },
        ].map(({ icon: Icon, label, value, suffix, note }) => (
          <div className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={16} />
            </div>
            <strong>
              {value}
              <small>{suffix}</small>
            </strong>
            <p>{note}</p>
          </div>
        ))}
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <h2>
              Recent practice<span>{sessions.length}</span>
            </h2>
            <Link href="/history" className="text-link">
              View all
              <ArrowUpRight size={14} />
            </Link>
          </div>
          {sessions.length ? (
            <div className="session-list">
              {sessions.slice(0, 4).map((s) => (
                <Link href={'/sessions/' + s.id} className="session-row" key={s.id}>
                  <div className="session-icon">
                    <Play size={16} />
                  </div>
                  <div>
                    <strong>{getExercise(s.exerciseId)?.title || 'Practice session'}</strong>
                    <span>
                      {getExercise(s.exerciseId)?.category} ·{' '}
                      {s.createdAt.toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      })}
                    </span>
                  </div>
                  <span className={'status-tag ' + s.status}>
                    {s.status === 'completed'
                      ? 'Reviewed'
                      : s.status === 'partial'
                        ? 'Partial feedback'
                        : s.status === 'failed'
                          ? 'Try again'
                          : s.status}
                  </span>
                  <span className="mono duration">
                    {s.duration ? formatDuration(s.duration) : '—'}
                  </span>
                  <ArrowUpRight size={15} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Your first session starts a story."
              description="Record a response, reflect on the feedback, and make your next attempt a little more intentional."
              href={'/practice/' + recommendation.id}
              label="Start your first practice"
            />
          )}
        </section>
        <section className="panel focus-panel">
          <div className="panel-heading">
            <h2>Your current focus</h2>
            <Focus size={17} />
          </div>
          {focuses.length ? (
            <div className="focus-list">
              {focuses.map((f, i) => (
                <div key={i}>
                  <span>0{i + 1}</span>
                  <h3>{f.title}</h3>
                  <p>{f.practice}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="focus-start">
              <div className="focus-symbol">
                <Focus size={32} strokeWidth={1} />
              </div>
              <h3>Find your next focus.</h3>
              <p>
                After your first analysis, your highest-priority practice actions will appear here.
              </p>
              <span className="quiet-note">
                <Check size={12} />
                Grounded in your own response
              </span>
            </div>
          )}
        </section>
      </div>
      <section className="explore-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">BUILD YOUR RANGE</span>
            <h2>What’s your next conversation?</h2>
          </div>
          <Link href="/practice" className="text-link">
            All exercises
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="dashboard-exercises">
          {['Job Interviews', 'Public Speaking', 'Explaining Complex Topics'].map((category) => {
            const Icon = categoryIcons[category];
            const count = exercises.filter((e) => e.category === category).length;
            return (
              <Link
                className="explore-card"
                key={category}
                href={'/practice?category=' + encodeURIComponent(category)}
              >
                <Icon size={25} strokeWidth={1.3} />
                <h3>{category}</h3>
                <p>
                  {count} {count === 1 ? 'exercise' : 'exercises'}
                  <ArrowUpRight size={15} />
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
