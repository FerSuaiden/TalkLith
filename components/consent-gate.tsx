'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { LoaderCircle, ShieldCheck } from 'lucide-react';

/** Shown once to signed-in users who have not accepted the current Terms (accounts created earlier, or after an update). */
export function ConsentGate({ version, points, firstTime }: { version: string; points: string[]; firstTime: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  async function accept() {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/account/consent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version }) });
      if (!r.ok) throw new Error((await r.json()).error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
      setBusy(false);
    }
  }
  return (
    <section className="consent-gate" aria-labelledby="consent-title">
      <ShieldCheck size={30} strokeWidth={1.4} />
      <span className="eyebrow">{firstTime ? 'ONE QUICK THING' : 'WE UPDATED OUR TERMS'}</span>
      <h1 id="consent-title">{firstTime ? 'Before your first practice' : 'Please review the updated terms'}</h1>
      <p>You only need to do this once. By continuing you agree to the <Link href="/terms" target="_blank">Terms</Link> and the <Link href="/privacy" target="_blank">Privacy Notice</Link>. In short:</p>
      <ul>
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="consent-actions">
        <button className="button primary" onClick={accept} disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={17} /> : 'I agree, continue'}
        </button>
        <button className="button ghost" onClick={() => signOut({ callbackUrl: '/' })}>
          Log out
        </button>
      </div>
    </section>
  );
}
