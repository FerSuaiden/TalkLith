'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CheckCircle2, LoaderCircle } from 'lucide-react';
import { PasswordField } from './password-field';

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email'));
    setBusy(true);
    setError('');
    try {
      await post('/api/password/forgot', { email });
      setSent(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <div className="auth-form">
        <div className="notice success">
          <CheckCircle2 size={18} />
          <p>If an account exists for {sent}, a reset link is on its way. It expires in 1 hour. Check your spam folder too.</p>
        </div>
        <div className="auth-switch">
          <Link href="/login">Back to log in</Link>
        </div>
      </div>
    );
  return (
    <form onSubmit={submit} className="auth-form">
      <label>
        Email address
        <input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@company.com" required />
      </label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <button disabled={busy} className="button primary full" type="submit">
        {busy ? <LoaderCircle size={17} className="spin" /> : 'Send reset link'}
      </button>
      <div className="auth-switch">
        Remembered it? <Link href="/login">Log in</Link>
      </div>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password'));
    if (password !== String(f.get('confirm'))) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await post('/api/password/reset', { token, password });
      router.push('/login?reset=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
      setBusy(false);
    }
  }
  if (!token)
    return (
      <div className="auth-form">
        <div className="error-message">This link is incomplete. Request a new reset link.</div>
        <Link className="button primary full" href="/forgot-password">
          Request a new link
        </Link>
      </div>
    );
  return (
    <form onSubmit={submit} className="auth-form">
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        minLength={10}
        maxLength={72}
        placeholder="At least 10 characters"
        required
      />
      <PasswordField
        label="Confirm new password"
        name="confirm"
        autoComplete="new-password"
        minLength={10}
        maxLength={72}
        required
      />
      {error && <div className="error-message" role="alert">{error}</div>}
      <button disabled={busy} className="button primary full" type="submit">
        {busy ? <LoaderCircle size={17} className="spin" /> : 'Save new password'}
        {!busy && <ArrowUpRight size={17} />}
      </button>
    </form>
  );
}
