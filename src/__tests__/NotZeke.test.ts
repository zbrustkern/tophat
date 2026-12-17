// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existingAccount, exchange } from '@/lib/notzeke-server';
import { issuerFor } from '@/lib/notzeke-config';

const authTime = Math.floor(Date.now() / 1000);
const proof = { google: 'google-subject', authTime };
const account = { uid: 'original-financial-uid', emailVerified: true,
  providerData: [{ providerId: 'google.com', uid: proof.google }] };
function mockAuth(overrides = {}) {
  return {
    getUserByProviderUid: vi.fn().mockResolvedValue({ ...account, ...overrides }),
    createCustomToken: vi.fn().mockResolvedValue('local-only'),
  };
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('NotZeke pilot', () => {
  it('mints only for the pre-existing Google subject without adding roles', async () => {
    const auth = mockAuth();
    await existingAccount(auth, proof);
    expect(auth.getUserByProviderUid).toHaveBeenCalledWith('google.com', proof.google);
    expect(auth.createCustomToken).toHaveBeenCalledWith(account.uid);
  });
  it.each([{ disabled: true }, { emailVerified: false }, { providerData: [] },
    { multiFactor: { enrolledFactors: [{}] } }, { tokensValidAfterTime: new Date(Date.now() + 5000).toISOString() },
    { providerData: [{ providerId: 'google.com', uid: 'other' }] }])('rejects ineligible users %o', async opts => {
    const auth = mockAuth(opts);
    await expect(existingAccount(auth, proof)).rejects.toThrow();
    expect(auth.createCustomToken).not.toHaveBeenCalled();
  });
  it('rejects stale proof before account lookup', async () => {
    const auth = mockAuth();
    await expect(existingAccount(auth, { ...proof, authTime: authTime - 370 })).rejects.toThrow();
    expect(auth.getUserByProviderUid).not.toHaveBeenCalled();
  });
  it('pins each issuer and fails closed when disabled or misconfigured', async () => {
    vi.stubEnv('NEXT_PUBLIC_NOTZEKE_SIGNIN', '');
    expect(issuerFor('planner-cac2a')).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_NOTZEKE_SIGNIN', 'enabled');
    expect(issuerFor('planner-cac2a')).toBe('https://staging.notzeke.com');
    expect(issuerFor('tophat-financial')).toBe('https://notzeke.com');
    expect(issuerFor('unknown')).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'planner-cac2a');
    vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'tophat-financial');
    vi.stubGlobal('fetch', vi.fn());
    await expect(exchange(new Request('https://example.test'))).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
