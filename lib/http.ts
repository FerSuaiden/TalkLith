import { NextResponse } from 'next/server';
import { z } from 'zod';
import { origin } from './config';
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function sameOrigin(request: Request) {
  if (request.headers.get('origin') !== origin())
    throw new ApiError(
      403,
      'This request must come from Talklith. Refresh the page and try again.',
    );
}
export function apiError(error: unknown) {
  if (error instanceof ApiError)
    return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof z.ZodError)
    return NextResponse.json(
      { error: 'Please check the information you entered.' },
      { status: 400 },
    );
  console.error('API operation failed:', error instanceof Error ? error.name : 'UnknownError');
  void import('./alert').then(({ alert }) => alert('api_error', `A request failed with ${error instanceof Error ? error.name : 'UnknownError'}.`)).catch(() => {});
  return NextResponse.json(
    { error: 'We couldn’t complete this request. Please try again.' },
    { status: 500 },
  );
}
