import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/clientApp';
import { firestoreFields } from '@/lib/firebase/planStorage';
import { useFinanceScope } from '@/contexts/FinanceScope';
import type { CreditCard, MonthlySpend, SpendCategory, Valuations } from '@/types/optimization';

interface WalletProfile {
  spend?: MonthlySpend;
  valuations?: Valuations;
  currentWalletIds?: Record<SpendCategory, string>;
  customCards?: CreditCard[];
  targetCardId?: string;
  targetTierReq?: number;
  targetAirline?: 'united' | 'american';
  organicStatus?: { united: number; american: number };
  airlineSpendSource?: 'manual' | 'wallet';
  airlineManualSpend?: MonthlySpend;
}

export function useWalletProfile() {
  const { scope, isCurrentScope } = useFinanceScope();
  const [loaded, setLoaded] = useState<{ scope: typeof scope; profile: WalletProfile } | null>(null);
  const [feedback, setFeedback] = useState<{ scope: typeof scope; message: string; failed: boolean } | null>(null);
  const [savingScope, setSavingScope] = useState<typeof scope | null>(null);
  const profile = loaded?.scope === scope ? loaded.profile : null;
  const isSaving = savingScope === scope;

  useEffect(() => {
    if (scope.kind !== 'account' || !isCurrentScope()) return;
    if (!db) {
      setFeedback({ scope, message: 'Could not connect to your wallet profile.', failed: true });
      return;
    }
    let cancelled = false;
    getDoc(doc(db, 'wallets', scope.uid)).then(snapshot => {
      if (cancelled || !isCurrentScope()) return;
      setLoaded({ scope, profile: (snapshot.data() ?? {}) as WalletProfile });
    }).catch(error => {
      if (cancelled || !isCurrentScope()) return;
      console.error('Failed to load wallet profile:', error);
      setFeedback({ scope, message: 'Could not load your wallet profile. Reload the page to try again.', failed: true });
    });
    return () => {
      cancelled = true;
    };
  }, [scope, isCurrentScope]);

  const saveProfile = async (changes: WalletProfile) => {
    if (scope.kind !== 'account' || !db || !profile || isSaving || !isCurrentScope()) return;
    setSavingScope(scope);
    setFeedback(null);
    try {
      await setDoc(doc(db, 'wallets', scope.uid), firestoreFields(changes), { merge: true });
      if (isCurrentScope()) setFeedback({ scope, message: 'Saved.', failed: false });
    } catch (error) {
      if (!isCurrentScope()) return;
      console.error('Failed to save wallet profile:', error);
      setFeedback({ scope, message: 'Could not save. Your edits are still on this page.', failed: true });
    } finally {
      if (isCurrentScope()) setSavingScope(null);
    }
  };

  return {
    isAccount: scope.kind === 'account',
    profile,
    isSaving,
    feedback: feedback?.scope === scope ? feedback : null,
    saveProfile,
  };
}
