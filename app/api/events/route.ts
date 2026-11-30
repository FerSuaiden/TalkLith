import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { track } from '@/lib/events';
import { cleanSource } from '@/lib/source';

/** Anonymous page views for the top of the funnel. No cookies, no IP stored; bots are skipped. */
const body = z.object({ name: z.enum(['landing_view', 'signup_view']), source: z.string().max(64).optional() });

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const ua = request.headers.get('user-agent') ?? '';
    if (!ua || /bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return NextResponse.json({ ok: true });
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    await rateLimit('event:' + ip, 60, 3600);
    const { name, source } = body.parse(await request.json());
    await track(name, null, { source: cleanSource(source) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
