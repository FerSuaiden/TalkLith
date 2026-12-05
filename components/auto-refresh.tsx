'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

/** Re-renders the current server page every few seconds (bounded), e.g. while a payment is confirmed. */
export function AutoRefresh({ seconds, maxTimes }: { seconds: number; maxTimes: number }) {
  const router = useRouter();
  const count = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (++count.current > maxTimes) return clearInterval(id);
      router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds, maxTimes]);
  return null;
}
