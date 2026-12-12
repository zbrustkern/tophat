'use client';

import { createContext, useState, useEffect, useContext, useCallback, type ReactNode } from 'react';
import { useDemoMode } from './DemoModeContext';
import { useFinanceScope } from './FinanceScope';
import { db } from '@/lib/firebase/clientApp';
import { collection, onSnapshot } from 'firebase/firestore';
import { readPlanDocument } from '@/lib/firebase/planStorage';
import type { Plan } from '@/types/chart';
import { guestKey, readGuestStart, type StartingPoint } from '@/lib/startingPoint';
import { DEMO_PLANS } from '@/lib/demoEngine';

interface PlansContextType {
  plans: Plan[];
  loading: boolean;
  error: string | null;
  isDemoMode: boolean;
  toggleDemoMode: (enabled?: boolean) => void;
  guestStart: StartingPoint | null;
  setGuestStart: (input: StartingPoint | null) => void;
  refreshPlans: () => Promise<void>;
  acceptSavedPlan: (plan: Plan) => void;
  acceptDeletedPlan: (planId: string) => void;
}

type Scope = ReturnType<typeof useFinanceScope>['scope'];

interface AccountPlans {
  scope: Scope;
  plans: Plan[];
  pending: Plan[];
  error: string | null;
}

const PlansContext = createContext<PlansContextType | undefined>(undefined);
const EMPTY_PLANS: Plan[] = [];

function refreshPlans() {
  // The active account is kept up to date by its listener.
  return Promise.resolve();
}

export function PlansProvider({ children }: { children: ReactNode }) {
  const { isDemoMode, toggleDemoMode } = useDemoMode();
  const { scope, isCurrentScope } = useFinanceScope();
  const [guest, setGuest] = useState<ReturnType<typeof readGuestStart> | undefined>();
  useEffect(() => {
    setGuest(scope.kind === 'guest' ? readGuestStart() : undefined);
  }, [scope]);
  function setGuestStart(input: StartingPoint | null) {
    if (scope.kind !== 'guest' || !isCurrentScope()) throw new Error('The current profile changed.');
    if (input) sessionStorage.setItem(guestKey, JSON.stringify({ input, date: new Date().toISOString() }));
    else sessionStorage.removeItem(guestKey);
    setGuest(readGuestStart());
  }
  const [account, setAccount] = useState<AccountPlans | null>(null);
  const current = account?.scope === scope ? account : null;

  useEffect(() => {
    if (scope.kind !== 'account' || !db || !isCurrentScope()) return;
    const database = db;
    let revision = 0;
    let cancelled = false;

    const reportError = (error: unknown) => {
      console.error('Error loading plans:', error);
      setAccount(previous => ({
        ...(previous?.scope === scope ? previous : { scope, plans: [], pending: [] }),
        error: 'Failed to load plans from database.',
      }));
    };

    const plansRef = collection(database, 'users', scope.uid, 'plans');
    const unsubscribe = onSnapshot(plansRef, async snapshot => {
      const request = ++revision;
      if (cancelled || !isCurrentScope()) return;
      try {
        const plans = await Promise.all(snapshot.docs.map(plan => (
          readPlanDocument(database, scope.uid, plan.id, plan.data())
        )));
        if (cancelled || request !== revision || !isCurrentScope()) return;
        setAccount(previous => {
          const pending = previous?.scope === scope
            ? previous.pending.filter(saved => !plans.some(plan => (
              plan.id === saved.id && plan.lastUpdated >= saved.lastUpdated
            ))) : [];
          return { scope, plans, pending, error: null };
        });
      } catch (error) {
        if (!cancelled && request === revision && isCurrentScope()) reportError(error);
      }
    }, error => {
      revision++;
      if (!cancelled && isCurrentScope()) reportError(error);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [scope, isCurrentScope]);

  const acceptSavedPlan = useCallback((saved: Plan) => {
    if (scope.kind !== 'account' || !isCurrentScope()) return;
    setAccount(previous => {
      const current = previous?.scope === scope ? previous : { scope, plans: [], pending: [], error: null };
      const confirmed = current.plans.find(plan => plan.id === saved.id);
      if (confirmed && confirmed.lastUpdated >= saved.lastUpdated) return current;
      return { ...current, pending: [...current.pending.filter(plan => plan.id !== saved.id), saved] };
    });
  }, [scope, isCurrentScope]);

  const acceptDeletedPlan = useCallback((id: string) => {
    if (scope.kind !== 'account' || !isCurrentScope()) return;
    setAccount(current => current?.scope === scope ? {
      ...current,
      plans: current.plans.filter(plan => plan.id !== id),
      pending: current.pending.filter(plan => plan.id !== id),
    } : current);
  }, [scope, isCurrentScope]);

  let plans = scope.kind === 'demo' ? DEMO_PLANS : scope.kind === 'guest' ? guest?.plans ?? EMPTY_PLANS : current?.plans ?? EMPTY_PLANS;
  if (current?.pending.length) {
    plans = [
      ...plans.filter(plan => !current.pending.some(saved => saved.id === plan.id)),
      ...current.pending,
    ];
  }

  return (
    <PlansContext.Provider value={{
      plans,
      guestStart: scope.kind === 'guest' ? guest?.input ?? null : null,
      setGuestStart,
      loading: scope.kind === 'loading' || (scope.kind === 'guest' && guest === undefined) || (scope.kind === 'account' && !!db && !current),
      error: current?.error ?? null,
      isDemoMode,
      toggleDemoMode,
      refreshPlans,
      acceptSavedPlan,
      acceptDeletedPlan,
    }}>
      {children}
    </PlansContext.Provider>
  );
}

export function usePlans() {
  const context = useContext(PlansContext);
  if (!context) throw new Error('usePlans must be used within a PlansProvider');
  return context;
}
