'use client';
import { useState } from 'react';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, LoaderCircle } from 'lucide-react';
import { CONSENT_POINTS } from '@/lib/legal';
import { firstTouchSource } from './page-beacon';
export function AuthForm({ register = false, next = '/dashboard' }: { register?: boolean; next?: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email'));
    const password = String(form.get('password'));
    try {
      if (register) {
        const response = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, name: form.get('name'), acceptTerms: form.get('acceptTerms') === 'on', source: firstTouchSource() }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
      }
      const result = await signIn('credentials', { email, password, redirect: false });
      if (result?.error)
        throw new Error(
          'We couldn’t sign you in. Check your email and password, or wait a few minutes if you’ve tried several times.',
        );
      router.push(next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="auth-form">
      {register && (
        <label>
          Your name
          <input
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={60}
            placeholder="Alex Morgan"
            required
          />
        </label>
      )}
      <label>
        Email address
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="you@company.com"
          required
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          minLength={10}
          maxLength={72}
          placeholder={register ? 'At least 10 characters' : 'Your password'}
          required
        />
      </label>
      {register && (
        <div className="terms-consent">
          <label className="checkbox-label">
            <input type="checkbox" name="acceptTerms" required />
            <span>
              I agree to the{' '}
              <Link href="/terms" target="_blank">
                Terms
              </Link>{' '}
              and the{' '}
              <Link href="/privacy" target="_blank">
                Privacy Notice
              </Link>
              . You only do this once.
            </span>
          </label>
          <details>
            <summary>What this means, in short</summary>
            <ul>
              {CONSENT_POINTS.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {!register && (
        <Link className="forgot-link" href="/forgot-password">
          Forgot your password?
        </Link>
      )}
      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}
      <button disabled={busy} className="button primary full" type="submit">
        {busy ? (
          <LoaderCircle size={17} className="spin" />
        ) : register ? (
          'Create your free account'
        ) : (
          'Welcome back'
        )}
        {!busy && <ArrowUpRight size={17} />}
      </button>
      <div className="auth-switch">
        {register ? 'Already have an account?' : 'New to Talklith?'}{' '}
        <Link href={register ? '/login' : '/signup'}>
          {register ? 'Log in' : 'Start practicing'}
        </Link>
      </div>
    </form>
  );
}
