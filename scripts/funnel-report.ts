/**
 * The sign-up → practice → purchase funnel from first-party events (lib/events.ts).
 * Usage: npm run funnel:report [-- --days 30]
 */
import 'dotenv/config';
import { db } from '../lib/db';

const arg = process.argv.indexOf('--days');
const days = arg > 0 ? Math.max(1, Number(process.argv[arg + 1]) || 30) : 30;
const since = new Date(Date.now() - days * 86400000);

const events = await db.event.findMany({ where: { createdAt: { gte: since } }, select: { name: true, userId: true, props: true } });
const prop = (e: { props: unknown }, k: string) => (e.props as Record<string, unknown> | null)?.[k];
const count = (name: string) => events.filter((e) => e.name === name).length;
const users = (name: string, where: (e: (typeof events)[number]) => boolean = () => true) =>
  new Set(events.filter((e) => e.name === name && e.userId && where(e)).map((e) => e.userId)).size;

const signups = users('signup');
const steps: [string, number][] = [
  ['Landing page views', count('landing_view')],
  ['Sign-up page views', count('signup_view')],
  ['Sign-ups', signups],
  ['Email confirmed', users('email_verified')],
  ['Submitted a 1st answer', users('analysis_submitted', (e) => prop(e, 'attempt') === 1)],
  ['Answered the same question again', users('analysis_submitted', (e) => Number(prop(e, 'attempt')) >= 2)],
  ['Hit a free limit or a Pro question', new Set(events.filter((e) => (e.name === 'limit_reached' || e.name === 'gate_view') && e.userId).map((e) => e.userId)).size],
  ['Opened the plan (free users)', users('plan_view')],
  ['Started checkout', users('checkout_started')],
  ['Subscribed', users('subscribed')],
];
const pad = (s: string, n: number) => s + ' '.repeat(Math.max(1, n - s.length));
console.log(`Talklith funnel, last ${days} days (since ${since.toISOString().slice(0, 10)})\n`);
for (const [label, n] of steps) {
  const ofSignups = signups && !label.includes('views') && label !== 'Sign-ups' ? `  ${Math.round((n / signups) * 100)}% of sign-ups` : '';
  console.log(pad(label, 38) + String(n).padStart(6) + ofSignups);
}
const views = count('landing_view');
if (views) console.log(`\nVisit → sign-up: ${((signups / views) * 100).toFixed(1)}%`);
const canceled = users('subscription_canceled');
if (canceled) console.log(`Canceled (will end at period end): ${canceled}`);

const done = events.filter((e) => e.name === 'analysis_completed');
const failed = events.filter((e) => e.name === 'analysis_failed');
const secs = done.map((e) => Number(prop(e, 'seconds'))).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
console.log(`\nAnalyses: ${done.length} finished (${done.filter((e) => prop(e, 'status') === 'partial').length} without content feedback), ${failed.length} failed (${failed.filter((e) => prop(e, 'reason') === 'system').length} on our side)`);
if (secs.length) console.log(`Time from upload to feedback: median ${secs[Math.floor(secs.length / 2)]} s, slowest ${secs.at(-1)} s`);

const bySource = new Map<string, { views: number; signups: number }>();
for (const e of events) {
  const s = String(prop(e, 'source') ?? '');
  if (!s || (e.name !== 'landing_view' && e.name !== 'signup')) continue;
  const row = bySource.get(s) ?? { views: 0, signups: 0 };
  if (e.name === 'landing_view') row.views++;
  else row.signups++;
  bySource.set(s, row);
}
if (bySource.size) {
  console.log('\nBy source (first touch)        views  sign-ups');
  for (const [s, r] of [...bySource].sort((a, b) => b[1].signups - a[1].signups || b[1].views - a[1].views))
    console.log(pad(s, 30) + String(r.views).padStart(6) + String(r.signups).padStart(10));
}
const usage = await db.llmUsage.findMany({ where: { day: { gte: since.toISOString().slice(0, 10) } } });
const cost = usage.reduce((n, d) => n + d.costMicros, 0) / 1e6;
if (usage.length) console.log(`\nLanguage model: ${usage.reduce((n, d) => n + d.calls, 0)} calls, about $${cost.toFixed(2)} (estimate)`);
await db.$disconnect();
