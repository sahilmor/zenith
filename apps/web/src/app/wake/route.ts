import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const tryFor = 4 * 60_000;

/**
 * Vercel opens this once a day (see `crons` in vercel.json). The API keeps itself awake, so mostly
 * one request is enough. If it did fall asleep, this knocks until it is up and has its database.
 */
export async function GET(): Promise<Response> {
  const until = Date.now() + tryFor;
  while (Date.now() < until) {
    const answer = await fetch(`${env.NEXT_PUBLIC_API_URL}/health/ready`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(90_000),
    }).catch(() => null);
    if (answer?.ok) return Response.json({ status: 'awake' });
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  console.error('The API did not wake up');
  return Response.json({ status: 'asleep' }, { status: 503 });
}
