'use client';

import { createContext, useState, useEffect, useContext, useCallback, type ReactNode } from 'react';
import { useFinanceScope } from './FinanceScope';
import { db } from '@/lib/firebase/clientApp';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { firestoreFields } from '@/lib/firebase/planStorage';
import type { GlobalSettings } from '@/types/chart';
import { DEMO_SETTINGS } from '@/lib/demoEngine';
import { selectionsCleared } from '@/lib/startingPoint';

interface SettingsContextType {
  settings: GlobalSettings | null;
  loading: boolean;
  error: string | null;
  updateSettings: (newSettings: Partial<GlobalSettings>) => Promise<void>;
}

const defaultSettings: GlobalSettings = {
  taxRate: 0.24,
  returnRate: 0.07,
  withdrawalRate: 0.04,
  inflationRate: 0.03,
  currentAge: 35,
  retirementAge: 65,
  payors: ['Person 1', 'Person 2', 'Joint'],
  incomes: [
    { payorId: 'Person 1', amount: 0 },
    { payorId: 'Person 2', amount: 0 },
  ],
  filingStatus: 'Single',
  stateOfResidence: 'TX',
  dependents: 0,
  activePlans: {},
};

type Scope = ReturnType<typeof useFinanceScope>['scope'];
interface ScopedSettings {
  scope: Scope;
  settings: GlobalSettings;
  error: string | null;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

function readLocalSettings(key: string): GlobalSettings {
  try {
    const stored = localStorage.getItem(key);
    if (stored) return { ...defaultSettings, ...JSON.parse(stored) };
  } catch (error) {
    console.warn('Failed to read local settings:', error);
  }
  return defaultSettings;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { scope, isCurrentScope } = useFinanceScope();
  const [stored, setStored] = useState<ScopedSettings | null>(null);
  const current = stored?.scope === scope ? stored : null;
  // The old shared key could hold a signed-in user's settings.
  const storageKey = `tophat_local_settings:${scope.key}`;

  useEffect(() => {
    if (scope.kind === 'loading' || scope.kind === 'demo' || !isCurrentScope()) return;
    if (scope.kind === 'guest' || !db) {
      setStored({ scope, settings: readLocalSettings(storageKey), error: null });
      return;
    }
    if (scope.kind !== 'account') return;

    let cancelled = false;
    const docRef = doc(db, 'users', scope.uid, 'settings', 'global');
    const unsubscribe = onSnapshot(docRef, snapshot => {
      if (cancelled || !isCurrentScope()) return;
      setStored({ scope, settings: { ...defaultSettings, ...snapshot.data() }, error: null });
    }, error => {
      if (cancelled || !isCurrentScope()) return;
      console.error('Error subscribing to global settings:', error);
      setStored({
        scope,
        settings: readLocalSettings(storageKey),
        error: 'Failed to load cloud settings. Using settings stored on this device for this account.',
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [scope, storageKey, isCurrentScope]);

  const updateSettings = useCallback(async (newSettings: Partial<GlobalSettings>) => {
    if (scope.kind === 'demo') throw new Error('Demo settings are read-only.');
    if (scope.kind === 'loading' || !isCurrentScope()) throw new Error('Settings are loading or the profile changed.');

    const patch = firestoreFields(newSettings) as Partial<GlobalSettings>;
    const merged = { ...(current?.settings ?? defaultSettings), ...patch };

    try {
      if (scope.kind === 'account' && db) {
        await setDoc(doc(db, 'users', scope.uid, 'settings', 'global'), patch, { merge: true });
        if (!isCurrentScope()) throw new Error('The profile changed while settings were saving.');
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(merged));
      } catch (error) {
        if (scope.kind !== 'account' || !db) throw error;
        console.warn('Failed to cache account settings:', error);
      }
      setStored(previous => ({
        scope,
        settings: { ...(previous?.scope === scope ? previous.settings : defaultSettings), ...patch },
        error: null,
      }));
    } catch (error) {
      if (isCurrentScope()) {
        setStored(previous => ({
          scope,
          settings: previous?.scope === scope ? previous.settings : defaultSettings,
          error: 'Failed to save settings. Your edits are still on this page.',
        }));
      }
      throw error;
    }
  }, [scope, isCurrentScope, current, storageKey]);

  const settings = scope.kind === 'demo' ? DEMO_SETTINGS : current?.settings ?? null;
  // Guests only have the temporary plans from this tab. The stored guest preferences
  // stay intact when the preview is cleared or the user switches profiles.
  const effective = scope.kind === 'guest' && settings?.activePlans &&
    Object.keys(settings.activePlans).length > 0 && selectionsCleared(settings.activePlans)
    ? { ...settings, activePlans: {} } : settings;
  return (
    <SettingsContext.Provider value={{
      settings: effective,
      loading: scope.kind !== 'demo' && !current,
      error: current?.error ?? null,
      updateSettings,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used within a SettingsProvider');
  return context;
}
