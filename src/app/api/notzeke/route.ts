import { exchange } from '@/lib/notzeke-server';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  try {
    return Response.json({ token: await exchange(request) }, { headers });
  } catch {
    return Response.json({ error: 'Use your existing TopHat sign-in.' }, { status: 403, headers });
  }
}
