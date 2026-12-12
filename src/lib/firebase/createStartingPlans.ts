import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { planDocumentData } from './planStorage';
import { canStart, starterSelectionPatch } from '@/lib/startingPoint';
import type { GlobalSettings, Plan } from '@/types/chart';

export class StartingPlansConflict extends Error {
  constructor(message: string, readonly existingPlan?: Pick<Plan, 'id' | 'planType'>) {
    super(message);
  }
}

export async function createStartingPlans(db: Firestore, uid: string, plans: Plan[], isCurrent: () => boolean) {
  const documents = plans.map(p => doc(db, 'users', uid, 'plans', p.id));
  const settingsRef = doc(db, 'users', uid, 'settings', 'global');
  await runTransaction(db, async transaction => {
    if (!isCurrent()) throw new Error('The active profile changed.');
    const [records, settingsDoc] = await Promise.all([
      Promise.all(documents.map(ref => transaction.get(ref))),
      transaction.get(settingsRef)
    ]);
    if (!isCurrent()) throw new Error('The active profile changed.');
    const index = records.findIndex(record => record.exists());
    if (index !== -1) {
      const storedType = records[index].data()?.planType;
      const existingPlan = storedType === plans[index].planType ? { id: plans[index].id, planType: storedType } : undefined;
      throw new StartingPlansConflict('Starter plans already exist in this account.', existingPlan);
    }
    const settings: Partial<GlobalSettings> = settingsDoc.data() ?? {};
    if (!canStart([], settings)) throw new StartingPlansConflict('Your household income or plan selections changed during setup.');
    const patch = starterSelectionPatch(settings.activePlans, plans);
    plans.forEach((plan, i) => transaction.set(documents[i], planDocumentData(plan, uid)));
    if (Object.keys(patch).length) {
      transaction.set(settingsRef, { activePlans: patch }, { merge: true });
    }
  });
}
