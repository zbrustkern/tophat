import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { issuerFor } from './notzeke-config';

// Only a freshly verified Google subject already linked by TopHat's own
// Firebase Auth can select a UID. Never look up a plan by email.
export async function existingAccount(auth: Pick<Auth, 'getUserByProviderUid' | 'createCustomToken'>,
  proof: { google: string; authTime: number }) {
  const now = Math.floor(Date.now() / 1000);
  if (!proof.google || typeof proof.google !== 'string' || !Number.isSafeInteger(proof.authTime) ||
    proof.authTime > now + 30 || now - proof.authTime > 360) throw new Error('Stale identity');
  const user = await auth.getUserByProviderUid('google.com', proof.google);
  if (user.disabled || !user.emailVerified || user.multiFactor?.enrolledFactors?.length ||
    !user.providerData.some(p => p.providerId === 'google.com' && p.uid === proof.google) ||
    Date.parse(user.tokensValidAfterTime || '') > proof.authTime * 1000) throw new Error('Use regular sign-in');
  return auth.createCustomToken(user.uid);
}

export async function exchange(req: Request) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const issuer = issuerFor(projectId);
  const configured = process.env.FIREBASE_CONFIG;
  const projects = [process.env.GOOGLE_CLOUD_PROJECT, process.env.GCLOUD_PROJECT,
    configured?.startsWith('{') ? JSON.parse(configured).projectId : undefined];
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!issuer || !projectId || projects.some(id => id && id !== projectId) ||
    (projectId === 'demo-tophat-local' ? emulator !== '127.0.0.1:19099' : !!emulator) ||
    req.headers.get('content-type') !== 'application/json') throw new Error('Sign-in unavailable');
  const { code, verifier } = await req.json();
  if (![code, verifier].every(v => typeof v === 'string' && /^[\w-]{43}$/.test(v))) throw new Error('Invalid code');
  const response = await fetch(issuer + '/api/exchange', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: 'tophat', code, verifier }),
  });
  if (!response.ok) throw new Error('Not approved');
  const app = getApps().find(a => a.name === 'tophat-signin') || initializeApp({ projectId }, 'tophat-signin');
  if (app.options.projectId !== projectId) throw new Error('Incorrect project');
  return existingAccount(getAuth(app), await response.json());
}
