'use client';
import { useEffect } from 'react';
import { normalizeSource } from '@/lib/source';

const SOURCE_KEY = 'talklith.source';

/** First-touch traffic source, kept in this browser until sign-up (no cookie, nothing sent to third parties). */
export function firstTouchSource() {
  try {
    return localStorage.getItem(SOURCE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Counts an anonymous page view for the funnel and remembers where the visitor came from. */
export function PageBeacon({ name }: { name: 'landing_view' | 'signup_view' }) {
  useEffect(() => {
    let source = 'direct';
    try {
      const params = new URLSearchParams(location.search);
      source = normalizeSource({ utmSource: params.get('utm_source'), referrer: document.referrer, self: location.hostname.replace(/^www\./, '') });
      const stored = localStorage.getItem(SOURCE_KEY);
      if (!stored || (stored === 'direct' && source !== 'direct')) localStorage.setItem(SOURCE_KEY, source);
    } catch {
      /* private mode */
    }
    const key = 'talklith.viewed.' + name;
    try {
      if (sessionStorage.getItem(key)) return; // one view per tab session
      sessionStorage.setItem(key, '1');
    } catch {
      /* ignore */
    }
    fetch('/api/events', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, source }) }).catch(() => {});
  }, [name]);
  return null;
}
