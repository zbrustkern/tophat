import { doc, getDoc, type DocumentData, type Firestore } from 'firebase/firestore';
import type { Plan } from '@/types/chart';

function hasDetails(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0;
}

export async function readPlanDocument(database: Firestore, uid: string, id: string, data: DocumentData): Promise<Plan> {
  let details = hasDetails(data.details) ? data.details : data.formData;
  if (!hasDetails(details) && data.planType) {
    const nested = await getDoc(doc(database, 'users', uid, 'plans', id, 'details', 'main'));
    details = nested.data();
  }

  const updated = data.lastUpdated;
  const lastUpdated = typeof updated?.toDate === 'function' ? updated.toDate() : (
    updated instanceof Date || typeof updated === 'number' || typeof updated === 'string'
      ? new Date(updated)
      : new Date()
  );

  return {
    id,
    planName: data.planName || 'Untitled Plan',
    planType: data.planType,
    lastUpdated,
    details: hasDetails(details) ? details : {},
    ...(data.membership === 'standalone' || data.membership === 'baseline' || data.membership === 'variant'
      ? { membership: data.membership } : {}),
    ...(typeof data.sourcePlanId === 'string' ? { sourcePlanId: data.sourcePlanId } : {}),
  } as Plan;
}

export function planDocumentData(plan: Plan, uid: string) {
  return firestoreFields({
    planName: plan.planName,
    planType: plan.planType,
    details: plan.details,
    userId: uid,
    lastUpdated: plan.lastUpdated,
    membership: plan.membership,
    sourcePlanId: plan.sourcePlanId,
  });
}

function firestoreValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(item => item === undefined ? null : firestoreValue(item));
  }
  if (value && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Object.prototype || prototype === null) {
      return firestoreFields(value);
    }
  }
  return value;
}

export function firestoreFields(record: object): DocumentData {
  return Object.fromEntries(
    Object.entries(record)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, firestoreValue(value)])
  );
}
