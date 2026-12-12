import { useState, useCallback } from 'react';
import { db } from '@/lib/firebase/clientApp';
import { doc, setDoc, deleteDoc, collection } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { usePlans } from '@/contexts/PlansContext';
import { planDocumentData } from '@/lib/firebase/planStorage';
import type { Plan } from '@/types/chart';

export function usePlanManagement<T extends Plan>() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { scope, isCurrentScope } = useFinanceScope();
  const { acceptSavedPlan, acceptDeletedPlan } = usePlans();

  const ensureCurrentScope = useCallback(() => {
    if (!isCurrentScope()) throw new Error('The active profile changed.');
  }, [isCurrentScope]);

  const requireAccount = useCallback(() => {
    ensureCurrentScope();
    if (scope.kind === 'demo') throw new Error('Demo plans are read-only.');
    if (scope.kind !== 'account' || !db) throw new Error('Sign in to make changes to saved plans.');
    return { uid: scope.uid, database: db };
  }, [scope, ensureCurrentScope]);

  const savePlan = useCallback(async (plan: T): Promise<T> => {
    setLoading(true);
    setError(null);

    try {
      const { uid, database } = requireAccount();
      const isNew = plan.id === 'new';
      const docRef = isNew ? doc(collection(database, 'users', uid, 'plans')) : doc(database, 'users', uid, 'plans', plan.id);
      const saved = {
        ...plan,
        id: docRef.id,
        lastUpdated: new Date(),
        ...(isNew ? { membership: plan.membership ?? 'standalone' as const } : {}),
      };

      const data = planDocumentData(saved, uid);
      // Replace the complete edited details map, including fields explicitly cleared
      // in the form. Preserve unrelated document metadata outside the editor.
      await setDoc(docRef, data, { mergeFields: Object.keys(data) });
      ensureCurrentScope();
      acceptSavedPlan?.(saved);
      return saved;
    } catch (error) {
      if (isCurrentScope()) setError(error instanceof Error ? error.message : 'Failed to save plan.');
      throw error;
    } finally {
      if (isCurrentScope()) setLoading(false);
    }
  }, [requireAccount, ensureCurrentScope, isCurrentScope, acceptSavedPlan]);

  const deletePlan = useCallback(async (planId: string): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      const { uid, database } = requireAccount();
      await deleteDoc(doc(database, 'users', uid, 'plans', planId));
      ensureCurrentScope();
      acceptDeletedPlan?.(planId);
    } catch (error) {
      if (isCurrentScope()) setError(error instanceof Error ? error.message : 'Failed to delete plan.');
      throw error;
    } finally {
      if (isCurrentScope()) setLoading(false);
    }
  }, [requireAccount, ensureCurrentScope, isCurrentScope, acceptDeletedPlan]);

  const takeSnapshot = useCallback(async (planId: string): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      requireAccount();
      if (!planId || planId === 'new') throw new Error('Save this plan before taking a snapshot.');
      const snapshotFunction = httpsCallable<{ planId: string }, { success: boolean }>(getFunctions(), 'take_snapshot');
      const { data } = await snapshotFunction({ planId });
      ensureCurrentScope();
      if (!data.success) throw new Error('Failed to take snapshot.');
    } catch (error) {
      if (isCurrentScope()) setError(error instanceof Error ? error.message : 'Failed to take snapshot.');
      throw error;
    } finally {
      if (isCurrentScope()) setLoading(false);
    }
  }, [requireAccount, ensureCurrentScope, isCurrentScope]);

  return { loading, error, savePlan, deletePlan, takeSnapshot };
}
