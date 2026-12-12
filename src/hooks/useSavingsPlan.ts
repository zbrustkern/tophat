import { useState, useCallback } from 'react';
import { db } from '@/lib/firebase/clientApp';
import { doc, setDoc, deleteDoc, collection, getDoc } from 'firebase/firestore';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { planDocumentData, readPlanDocument } from '@/lib/firebase/planStorage';
import { SavingsPlan } from '@/types/chart';
import { usePlans } from '@/contexts/PlansContext';

export function useSavingsPlan(initialPlanId: string | null = null) {
  const { plans } = usePlans();
  const { scope, isCurrentScope } = useFinanceScope();

  const [plan, setPlan] = useState<SavingsPlan | null>(
    initialPlanId ? plans.find(p => p.id === initialPlanId) as SavingsPlan || null : null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createPlan = useCallback(async (newPlan: Omit<SavingsPlan, 'id' | 'lastUpdated'>) => {
    if (scope.kind !== 'account' || !db || !isCurrentScope()) throw new Error("Must be logged in to create plans");
    setLoading(true);
    setError(null);

    try {
      const docRef = doc(collection(db, 'users', scope.uid, 'plans'));
      const createdPlan: SavingsPlan = {
        ...newPlan,
        id: docRef.id,
        lastUpdated: new Date(),
        membership: newPlan.membership ?? 'standalone',
      };

      await setDoc(docRef, planDocumentData(createdPlan, scope.uid));
      if (!isCurrentScope()) throw new Error('The active profile changed.');
      setPlan(createdPlan);
      return createdPlan;
    } catch (error) {
      console.error("Error creating plan:", error);
      setError("Failed to create plan. Please try again.");
      throw error;
    } finally {
      setLoading(false);
    }
  }, [scope, isCurrentScope]);

  const updatePlan = useCallback(async (planToUpdate: SavingsPlan) => {
    if (scope.kind !== 'account' || !db || !isCurrentScope()) throw new Error("Must be logged in to update plans");
    setLoading(true);
    setError(null);
  
    try {
      const docRef = doc(db, 'users', scope.uid, 'plans', planToUpdate.id);
      const updatedPlan = { ...planToUpdate, lastUpdated: new Date() };
      await setDoc(docRef, planDocumentData(updatedPlan, scope.uid), { merge: true });
      if (!isCurrentScope()) throw new Error('The active profile changed.');
      setPlan(updatedPlan);
      return updatedPlan;
    } catch (error) {
      console.error("Error updating plan:", error);
      setError("Failed to update plan. Please try again.");
      throw error;
    } finally {
      setLoading(false);
    }
  }, [scope, isCurrentScope]);

  const deletePlan = useCallback(async (planId: string) => {
    if (scope.kind !== 'account' || !db || !isCurrentScope()) throw new Error("Must be logged in to delete plans");
    setLoading(true);
    setError(null);

    try {
      await deleteDoc(doc(db, 'users', scope.uid, 'plans', planId));
      if (!isCurrentScope()) throw new Error('The active profile changed.');
      setPlan(null);
    } catch (error) {
      console.error("Error deleting plan:", error);
      setError("Failed to delete plan. Please try again.");
      throw error;
    } finally {
      setLoading(false);
    }
  }, [scope, isCurrentScope]);

  const readPlan = useCallback(async (planId: string) => {
    if (scope.kind !== 'account' || !db || !isCurrentScope()) throw new Error("Must be logged in to read plans");
    setLoading(true);
    setError(null);

    try {
      const docSnap = await getDoc(doc(db, 'users', scope.uid, 'plans', planId));
      if (!isCurrentScope()) throw new Error('The active profile changed.');
      if (!docSnap.exists() || docSnap.data().planType !== 'savings') throw new Error('Plan not found.');
      const planData = await readPlanDocument(db, scope.uid, docSnap.id, docSnap.data()) as SavingsPlan;
      if (!isCurrentScope()) throw new Error('The active profile changed.');
      setPlan(planData);
      return planData;
    } catch (error) {
      console.error("Error reading plan:", error);
      setError("Failed to read plan. Please try again.");
      throw error;
    } finally {
      setLoading(false);
    }
  }, [scope, isCurrentScope]);

  const updatePlanField = useCallback((name: string, value: string | number) => {
    setPlan(prev => {
      if (!prev) return null;
      if (name === 'planName') {
        return { ...prev, planName: value as string };
      } else if (name in prev.details) {
        return {
          ...prev,
          details: {
            ...prev.details,
            [name]: typeof prev.details[name as keyof typeof prev.details] === 'number' ? Number(value) : value
          }
        };
      }
      return prev;
    });
  }, []);

  return { plan, loading, error, createPlan, updatePlan, deletePlan, readPlan, updatePlanField };
}