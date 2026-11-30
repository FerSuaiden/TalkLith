import Link from 'next/link';
import { ArrowRight, Check, ChevronRight, Clock3, LockKeyhole, Mic, Shuffle, Sparkles, Target } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { listedExercises, getExercise } from '@/lib/exercises';
import { canAnswer, getPlan } from '@/lib/entitlement';
import { practiceStats } from '@/lib/progress';
import { isReportV2 } from '@/lib/report';
import { formatDuration } from '@/components/ui';
import { sessionLabel } from '@/lib/custom-questions';
export const metadata = { title: 'Home' };

const STATUS: Record<string, string> = { completed: 'Feedback ready', partial: 'Partial feedback', failed: 'Didn’t finish', queued: 'Analyzing…', processing: 'Analyzing…', uploading: 'Uploading…' };

export default async function Dashboard() {
  const user = await requirePageUser();
  const [sessions, usage] = await Promise.all([
    db.session.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 40, include: { customQuestion: { select: { id: true, prompt: true } } } }),
    getPlan(user),
  ]);
  const first = user.name.split(' ')[0];
  const done = sessions.filter((s) => ['completed', 'partial'].includes(s.status));
  const left = usage.left;
  const outOfFree = !usage.pro && left === 0;
  const freeRetry = !usage.pro && left > 0;

  if (!sessions.length) {
    const start = getExercise('tell-your-story')!;
    return (
      <div className="home">
        <h1 className="home-title">Welcome, {first}.</h1>
        <p className="home-sub">
          {usage.pro ? 'Your first practice takes about three minutes.' : 'Your free practice: one question, answered twice. About three minutes each.'}
        </p>
        <section className="start-card">
          <span className="start-badge">Start here</span>
          <h2>“{start.prompt}”</h2>
          <p>The most common interview opener. Answer it out loud and get one clear thing to improve.</p>
          <ol className="start-steps">
            <li>
              <Clock3 size={16} /> Think for 30 seconds
            </li>
            <li>
              <Mic size={16} /> Answer out loud, 1 to 2 minutes
            </li>
            <li>
              <Target size={16} /> See what to fix, then try again
            </li>
          </ol>
          <Link className="button primary" href={'/practice/' + start.id}>
            Start my first practice <ArrowRight size={17} />
          </Link>
        </section>
        <div className="home-alt">
          <Link href="/explain">
            <Shuffle size={16} /> Or spin a random topic to read and explain
          </Link>
          <Link href="/practice">See all questions</Link>
        </div>
      </div>
    );
  }

  const stats = practiceStats(done);
  const latest = done.find((s) => isReportV2(s.report));
  const report = latest && isReportV2(latest.report) ? latest.report : null;
  const latestExercise = latest ? getExercise(latest.exerciseId) : null;
  const again = report?.briefing
    ? `/explain?topic=${report.briefing.id}&audience=${report.briefing.audience}`
    : latest?.customQuestion
      ? '/practice/q/' + latest.customQuestion.id
      : latestExercise
        ? '/practice/' + latestExercise.id
        : '/practice';
  const latestTitle = latest ? sessionLabel(latest).title : 'it';
  const practiced = new Set(done.map((s) => s.exerciseId));
  const suggestions = listedExercises
    .filter((e) => !practiced.has(e.id))
    .sort((a, b) => Number(b.category === user.focus) - Number(a.category === user.focus) || Number(b.free) - Number(a.free))
    .slice(0, 3);
  const weekDone = Math.min(stats.weekly, user.weeklyGoal);

  return (
    <div className="home">
      <div className="home-head">
        <div>
          <h1 className="home-title">Welcome back, {first}.</h1>
          <p className="home-sub">
            {stats.weekly >= user.weeklyGoal
              ? `${stats.weekly} ${stats.weekly === 1 ? 'practice' : 'practices'} this week. Weekly goal reached.`
              : `${stats.weekly} of ${user.weeklyGoal} practices this week.`}
            {stats.streak > 1 ? ` ${stats.streak}-day streak.` : ''}
          </p>
        </div>
        <Link className="button secondary small" href="/practice">
          New practice
        </Link>
      </div>
      {outOfFree && (
        <div className="upgrade-banner">
          <div>
            <strong>You’ve finished your free practice.</strong>
            <span> Pro gives you every question, 30 analyses a month and your progress over time.</span>
          </div>
          <Link className="button primary small" href="/settings#plan">
            Upgrade to Pro · $19.99/mo
          </Link>
        </div>
      )}
      {report && latest && (
        <section className="next-card">
          <span className="next-label">
            <Target size={15} /> Your next step
          </span>
          <h2>{report.focus.title}</h2>
          <p>{report.focus.drill}</p>
          <div className="next-actions">
            {outOfFree ? (
              <Link className="button secondary" href={'/sessions/' + latest.id}>
                Open last feedback
              </Link>
            ) : (
              <>
                <Link className="button primary" href={again}>
                  Try {report.briefing ? 'this topic' : '“' + latestTitle + '”'} again{freeRetry ? ' (free)' : ''} <ArrowRight size={16} />
                </Link>
                <Link className="text-link" href={'/sessions/' + latest.id}>
                  Open last feedback
                </Link>
              </>
            )}
          </div>
        </section>
      )}
      <div className="home-grid">
        <section className="home-panel">
          <div className="home-panel-head">
            <h2>Recent practice</h2>
            <Link href="/history">See all</Link>
          </div>
          <ul className="recent-list">
            {sessions.slice(0, 4).map((s) => {
              const { title } = sessionLabel(s);
              return (
                <li key={s.id}>
                  <Link href={'/sessions/' + s.id}>
                    <span className="recent-title">{title}</span>
                    <span className="recent-meta">
                      {s.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {s.duration ? ' · ' + formatDuration(s.duration) : ''}
                    </span>
                    {s.status === 'completed' ? (
                      <ChevronRight className="recent-go" size={18} aria-label="Open feedback" />
                    ) : (
                      <span className={'recent-status ' + s.status}>{STATUS[s.status] ?? s.status}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="home-panel">
          <div className="home-panel-head">
            <h2>This week</h2>
            <Link href="/settings">Change goal</Link>
          </div>
          <div className="week-goal">
            <strong>
              {stats.weekly}
              <span> / {user.weeklyGoal}</span>
            </strong>
            <div className="week-dots" aria-label={`${stats.weekly} of ${user.weeklyGoal} practices this week`}>
              {Array.from({ length: user.weeklyGoal }, (_, i) => (
                <i key={i} className={i < weekDone ? 'on' : ''}>
                  {i < weekDone && <Check size={12} />}
                </i>
              ))}
            </div>
            <p>{stats.weekly >= user.weeklyGoal ? 'Goal reached. Nice work.' : 'Short, regular practice beats one long session.'}</p>
          </div>
        </section>
      </div>
      {suggestions.length > 0 && (
        <section className="home-suggest">
          <h2>Try next</h2>
          <div className="suggest-grid">
            {suggestions.map((e) => {
              const locked = (!e.free && !usage.pro) || !canAnswer(usage, e.id);
              return (
                <Link key={e.id} className="suggest-card" href={locked ? '/settings?upgrade=question#plan' : '/practice/' + e.id}>
                  <span className="suggest-cat">{e.category}</span>
                  <strong>{e.title}</strong>
                  <span className="suggest-prompt">{e.prompt}</span>
                  <span className="suggest-foot">
                    {locked ? (
                      <>
                        <LockKeyhole size={13} /> Pro
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} /> {Math.round(e.seconds / 30) / 2} min
                      </>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
