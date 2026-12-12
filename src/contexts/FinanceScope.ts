'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAuth } from './AuthContext';
import { useDemoMode } from './DemoModeContext';

type FinanceScope =
  | { kind: 'loading' | 'guest' | 'demo'; key: 'loading' | 'guest' | 'demo' }
  | { kind: 'account'; key: string; uid: string };

export function useFinanceScope() {
  const { user, loading: authLoading, isCurrentUser } = useAuth();
  const { isDemoMode, demoModeReady, isDemoStateCurrent } = useDemoMode();
  const uid = user?.uid ?? null;

  const scope = useMemo<FinanceScope>(() => {
    if (!demoModeReady) return { kind: 'loading', key: 'loading' };
    if (isDemoMode) return { kind: 'demo', key: 'demo' };
    if (authLoading) return { kind: 'loading', key: 'loading' };
    if (!uid) return { kind: 'guest', key: 'guest' };
    return { kind: 'account', key: `account:${uid}`, uid };
  }, [authLoading, demoModeReady, isDemoMode, uid]);

  const currentScope = useRef(scope);
  currentScope.current = scope;

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const isCurrentScope = useCallback(() => (
    mounted.current && currentScope.current === scope && isDemoStateCurrent() &&
    (scope.kind === 'demo' || isCurrentUser === undefined || isCurrentUser(uid))
  ), [scope, isDemoStateCurrent, isCurrentUser, uid]);

  return { scope, isCurrentScope };
}
