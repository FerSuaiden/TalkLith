'use client';
import { useState } from 'react';
import { signIn, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  LoaderCircle,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { categories } from '@/lib/exercises';
import { PlanFeatures } from './marketing';
export function Settings({
  user,
  usage,
  billing,
  analysis,
  proAllowance,
}: {
  user: {
    name: string;
    email: string;
    weeklyGoal: number;
    focus: string;
    stripeCustomerId: boolean;
    hasSubscription: boolean;
    periodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    subscriptionStatus: string;
  };
  usage: { pro: boolean; used: number; limit: number };
  billing: boolean;
  analysis: boolean;
  proAllowance: number;
}) {
  const [goal, setGoal] = useState(user.weeklyGoal);
  const [focus, setFocus] = useState(user.focus);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwSaved, setPwSaved] = useState(false);
  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setPwSaved(false);
    if (pw.next !== pw.confirm) return setError('The new passwords do not match.');
    setBusy('password');
    try {
      const res = await fetch('/api/account/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: pw.current, next: pw.next }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      // other sessions are now signed out; get a fresh session for this one
      await signIn('credentials', { email: user.email, password: pw.next, redirect: false });
      setPw({ current: '', next: '', confirm: '' });
      setPwSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your password could not be changed.');
    } finally {
      setBusy('');
    }
  }
  const paymentProblem = ['past_due', 'unpaid', 'incomplete'].includes(user.subscriptionStatus);
  const fmt = (d: string | null) =>
    d
      ? new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      : '';
  const router = useRouter();
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSaved(false);
    setBusy('save');
    try {
      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weeklyGoal: goal, focus }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your preferences.');
    } finally {
      setBusy('');
    }
  }
  async function bill(kind: 'checkout' | 'portal') {
    setError('');
    setBusy(kind);
    try {
      const res = await fetch('/api/billing/' + kind, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (typeof data.url !== 'string') throw new Error('Billing is unavailable.');
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Billing could not be opened.');
      setBusy('');
    }
  }
  async function remove() {
    setBusy('delete');
    setError('');
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await signOut({ callbackUrl: '/' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your account could not be deleted.');
      setBusy('');
    }
  }
  return (
    <div className="settings-layout">
      <div>
        <section className="panel">
          <div className="panel-heading">
            <h2>Your practice preferences</h2>
            <ShieldCheck size={17} />
          </div>
          <form className="settings-form" onSubmit={save}>
            <div className="account-details">
              <div className="profile-avatar large">{user.name.charAt(0)}</div>
              <div>
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
            </div>
            <label>
              Weekly practice goal
              <select value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
                {Array.from({ length: 7 }, (_, i) => (
                  <option value={i + 1} key={i}>
                    {i + 1} {i ? 'sessions' : 'session'} per week
                  </option>
                ))}
              </select>
            </label>
            <label>
              My current focus
              <select value={focus} onChange={(e) => setFocus(e.target.value)}>
                {categories.slice(1).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div className="form-actions">
              <button disabled={!!busy} className="button secondary small">
                {busy === 'save' ? <LoaderCircle size={14} className="spin" /> : 'Save preferences'}
              </button>
              {saved && (
                <span className="saved-note" role="status">
                  <CheckCircle2 size={14} />
                  Saved
                </span>
              )}
            </div>
          </form>
        </section>
        <section className="panel privacy-settings">
          <div className="panel-heading">
            <h2>Your data, with intention</h2>
            <ShieldCheck size={17} />
          </div>
          <div className="panel-body">
            <p>
              Recordings stay on your device until you submit them. Uploaded recordings are private
              and expire within 24 hours. Transcripts and feedback stay available until you delete
              the session or your account.
            </p>
            <p>
              Audio is transcribed and measured on Talklith’s server. Only transcripts are sent to
              our AI provider for content feedback, as you agreed when you created your account.
              Provider-side retention is governed by the provider’s terms.
            </p>
            <Link className="text-link" href="/privacy">
              Read the privacy notice
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </section>
        {(!analysis || !billing) && (
          <section className="panel service-status">
            <div className="panel-heading">
              <h2>Practice availability</h2>
            </div>
            <div className="panel-body">
              <div>
                <span>Recording & playback</span>
                <span className="service-available">
                  <Check size={13} />
                  Available in supported browsers
                </span>
              </div>
              <div>
                <span>AI analysis</span>
                <span className={analysis ? 'service-available' : 'muted'}>
                  {analysis ? 'Configured' : 'Not configured in this environment'}
                </span>
              </div>
              <div>
                <span>Subscription checkout</span>
                <span className={billing ? 'service-available' : 'muted'}>
                  {billing ? 'Configured' : 'Not available yet'}
                </span>
              </div>
            </div>
          </section>
        )}
        <section className="panel">
          <div className="panel-heading">
            <h2>Password</h2>
            <KeyRound size={17} />
          </div>
          <form className="settings-form" onSubmit={changePassword}>
            <label>
              Current password
              <input
                type="password"
                autoComplete="current-password"
                maxLength={72}
                required
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
              />
            </label>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={72}
                required
                placeholder="At least 10 characters"
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
              />
            </label>
            <label>
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={72}
                required
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              />
            </label>
            <div className="form-actions">
              <button disabled={!!busy} className="button secondary small">
                {busy === 'password' ? (
                  <LoaderCircle size={14} className="spin" />
                ) : (
                  'Change password'
                )}
              </button>
              {pwSaved && (
                <span className="saved-note" role="status">
                  <CheckCircle2 size={14} />
                  Password changed. Other devices were signed out.
                </span>
              )}
            </div>
          </form>
        </section>
        <section className="account-deletion">
          <button className="button ghost small" onClick={() => setDeleting(!deleting)}>
            <Trash2 size={13} />
            Delete my account
          </button>
          {deleting && (
            <div className="deletion-confirm">
              <h3>Delete your account permanently?</h3>
              <p>
                This removes your recordings, transcripts, reports, goals, and account, and
                immediately cancels any active subscription. This cannot be undone. Your payment
                provider may retain transaction records.
              </p>
              <label>
                Confirm your password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  maxLength={72}
                />
              </label>
              <button
                onClick={remove}
                disabled={!password || !!busy}
                className="button danger small"
              >
                {busy === 'delete' ? 'Deleting…' : 'Permanently delete account'}
              </button>
            </div>
          )}
        </section>
      </div>
      <aside>
        <section className="billing-card" id="plan">
          <div className="plan-label">
            YOUR CURRENT PLAN<span className="tag">{usage.pro ? 'PRO' : 'FREE'}</span>
          </div>
          <h2>{usage.pro ? 'A habit worth keeping.' : 'Make room to grow.'}</h2>
          <p>
            {usage.pro
              ? 'Your deliberate practice routine, in one place.'
              : 'More opportunities to practice the moments that matter.'}
          </p>
          <div className="usage-detail">
            <strong>
              {usage.used}
              <span>/ {usage.limit} analyses</span>
            </strong>
            <div className="progress-track">
              <i style={{ width: Math.min(100, (usage.used / usage.limit) * 100) + '%' }} />
            </div>
            <span>{usage.pro ? 'Current billing period' : 'Complimentary lifetime allowance'}</span>
          </div>
          {usage.pro ? (
            <>
              <div className="billing-renewal">
                {user.cancelAtPeriodEnd ? (
                  <>
                    <strong>Your plan is canceled and ends on {fmt(user.periodEnd)}.</strong> You
                    keep Pro until then. Changed your mind? Resume it in billing.
                  </>
                ) : (
                  <>Renews on {fmt(user.periodEnd) || 'your next billing date'}.</>
                )}
                <br />
                $19.99 USD / month · {proAllowance} analyses per billing month
              </div>
              <button
                disabled={!!busy || !billing}
                className="button secondary full small"
                onClick={() => bill('portal')}
              >
                {busy === 'portal'
                  ? 'Opening billing…'
                  : user.cancelAtPeriodEnd
                    ? 'Resume or manage plan'
                    : 'Manage subscription'}
                <ArrowUpRight size={15} />
              </button>
              <p className="renewal-note">
                Update your card, download invoices or cancel anytime. Canceling keeps Pro until the
                end of the period you paid for.
              </p>
            </>
          ) : paymentProblem && user.hasSubscription ? (
            <>
              <div className="notice warning">
                <TriangleAlert size={17} />
                <p>
                  Your last payment didn’t go through, so Pro is paused. Update your payment method
                  to restore it.
                </p>
              </div>
              <button
                className="button primary full"
                disabled={!!busy || !billing}
                onClick={() => bill('portal')}
              >
                {busy === 'portal' ? 'Opening billing…' : 'Update payment method'}
                <ArrowUpRight size={16} />
              </button>
            </>
          ) : (
            <>
              <div className="upgrade-price">
                $19.99<span>/ month</span>
              </div>
              <PlanFeatures
                items={[
                  `${proAllowance} analyses per billing month`,
                  'All exercises and training programs',
                  'Progress trends across your attempts',
                  'Cancel anytime',
                ]}
              />
              <button
                className="button primary full"
                disabled={!!busy || !billing}
                onClick={() => bill(user.hasSubscription ? 'portal' : 'checkout')}
              >
                <Sparkles size={16} />
                {busy === 'checkout' || busy === 'portal'
                  ? 'Opening secure checkout…'
                  : user.hasSubscription
                    ? 'Manage billing & plan'
                    : 'Upgrade to Pro'}
                <ArrowUpRight size={16} />
              </button>
              <p className="renewal-note">
                Secure payment by Stripe. Billed monthly in USD and renews until you cancel. Cancel
                anytime in a couple of clicks; you keep Pro until the end of the paid month. Unused
                analyses do not roll over.
              </p>
            </>
          )}
          {!billing && (
            <p className="billing-unavailable">
              Subscription payments are not enabled in this environment. No payment will be taken.
            </p>
          )}
        </section>
        <div className="practice-note">
          <ShieldCheck size={20} />
          <h3>Just your communication.</h3>
          <p>
            No personality judgments. No accent scoring. Feedback is here to support your next
            practice.
          </p>
        </div>
      </aside>
      {error && (
        <div className="error-message settings-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
