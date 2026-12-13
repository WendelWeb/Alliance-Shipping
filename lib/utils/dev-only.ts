import { NextResponse } from 'next/server';

/**
 * Setup, debug and test endpoints exist only on a local `next dev` server.
 * On Vercel (production and preview) and with `next start`, NODE_ENV is 'production',
 * so they answer 404 before touching the database, the mailer or any secret.
 * middleware.ts blocks the same paths first; this is the second lock.
 */
export function devOnly(): NextResponse | null {
  if (process.env.NODE_ENV === 'development') return null;
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
