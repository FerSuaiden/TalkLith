import { NextResponse } from 'next/server';
import { analysisReady, billingReady, proLimit } from '@/lib/config';
export function GET() {
  return NextResponse.json(
    { analysis: analysisReady(), billing: billingReady(), proAllowance: proLimit() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
