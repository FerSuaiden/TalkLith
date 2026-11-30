'use client';
import { useState } from 'react';
import { MailCheck } from 'lucide-react';

/** Sends the confirmation link again; used in the studio banner and next to "Get my feedback". */
export function ResendVerification({ label = 'Send the link again' }: { label?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');
  async function send() {
    setState('busy');
    try {
      const r = await fetch('/api/account/verify-email', { method: 'POST' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (data.verified) location.reload();
      setState('sent');
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : 'Please try again.');
      setState('error');
    }
  }
  if (state === 'sent') return <span className="verify-sent">Sent. Check your inbox and spam folder.</span>;
  return (
    <>
      <button type="button" className="text-link verify-resend" onClick={send} disabled={state === 'busy'}>
        {state === 'busy' ? 'Sending…' : label}
      </button>
      {state === 'error' && <span className="verify-error">{message}</span>}
    </>
  );
}

export function VerifyBanner({ email }: { email: string }) {
  return (
    <div className="verify-banner" role="status">
      <MailCheck size={18} />
      <span>
        <strong>Confirm your email to get feedback.</strong> We sent a link to {email}.
      </span>
      <ResendVerification />
    </div>
  );
}
