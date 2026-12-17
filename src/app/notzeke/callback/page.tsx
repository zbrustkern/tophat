'use client';

import { useEffect, useRef, useState } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/lib/firebase/clientApp';
import { redeem } from '@/lib/notzeke';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { Button } from '@/components/ui/button';

export default function FinishSignIn() {
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const { scope } = useFinanceScope();

  useEffect(() => {
    if (started.current || scope.kind === 'loading') return;
    started.current = true;
    async function finish() {
      if (!auth || scope.kind !== 'guest' || auth.currentUser) throw new Error('Use regular sign-in');
      const { token } = await redeem();
      if (auth.currentUser || !token) throw new Error('Account changed');
      await signInWithCustomToken(auth, token);
      window.location.replace('/');
    }
    void finish().catch(() => setFailed(true));
  }, [scope.kind]);

  return <main className="mx-auto max-w-md py-12">
    <h1 className="font-display text-2xl text-foreground">TopHat sign-in</h1>
    {failed ? <>
      <p role="alert" className="my-4 text-muted-foreground">We couldn’t open your account. Use your usual TopHat login. This pilot requires an existing account with the same Google sign-in.</p>
      <Button asChild><a href="/">Return to TopHat</a></Button>
    </> : <p role="status" className="mt-4">Opening your account…</p>}
  </main>;
}
