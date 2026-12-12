import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { planDocumentData } from './planStorage';
import type { Plan } from '@/types/chart';

export async function createStartingPlans(db: Firestore, uid: string, plans: Plan[], isCurrent: () => boolean) {
  const documents = plans.map(p => doc(db, 'users', uid, 'plans', p.id));
  await runTransaction(db, async transaction => {
    if (!isCurrent()) throw new Error('The active profile changed.');
    const records = await Promise.all(documents.map(ref => transaction.get(ref)));
    if (records.some(record => record.exists())) throw new Error('These plans already exist. Refresh to open them.');
    if (!isCurrent()) throw new Error('The active profile changed.');
    plans.forEach((plan, i) => transaction.set(documents[i], planDocumentData(plan, uid)));
  });
}
