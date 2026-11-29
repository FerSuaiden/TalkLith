import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { origin } from '@/lib/config';
import { stripe } from '@/lib/billing';
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (!user.stripeCustomerId)
      throw new ApiError(400, 'There is no billing account to manage yet.');
    const portal = await stripe().billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: origin() + '/settings#plan',
      ...(process.env.STRIPE_PORTAL_CONFIGURATION ? { configuration: process.env.STRIPE_PORTAL_CONFIGURATION } : {}),
    });
    return NextResponse.json({ url: portal.url });
  } catch (error) {
    return apiError(error);
  }
}
