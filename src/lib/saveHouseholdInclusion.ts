import { doc, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/clientApp';
import type { GlobalSettings } from '@/types/chart';

type Selection = NonNullable<GlobalSettings['activePlans']>;
// Stable across object-key order and absent undefined fields; arrays remain explicit.
export function selectionVersion(active: Selection = {}): string {
  return JSON.stringify(Object.fromEntries(Object.entries(active).filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))));
}

/** Compare and write selection together. Never spread a stale activePlans map
 * over a concurrent cloud edit or rely on recursive merge to clear an array. */
export async function saveHouseholdInclusion({ expected, patch, uid, isCurrentScope, updateSettings }: {
  expected: Selection; patch: Selection; uid?: string; isCurrentScope: () => boolean;
  updateSettings: (patch: Partial<GlobalSettings>) => Promise<void>;
}) {
  if (!isCurrentScope()) throw new Error('The profile changed. Review this household again.');
  if (uid && db) {
    const ref = doc(db, 'users', uid, 'settings', 'global');
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!isCurrentScope()) throw new Error('The profile changed.');
      if (selectionVersion(snapshot.data()?.activePlans) !== selectionVersion(expected)) {
        throw new Error('Household selections changed. Review the latest choices and retry.');
      }
      transaction.set(ref, { activePlans: patch }, { merge: true });
    });
  } else {
    await updateSettings({ activePlans: { ...expected, ...patch } });
  }
}
