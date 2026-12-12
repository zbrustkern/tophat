import { doc, runTransaction } from 'firebase/firestore';
import type { useFinanceScope } from '@/contexts/FinanceScope';
import { db } from '@/lib/firebase/clientApp';
import { defaultSettings } from '@/lib/defaultSettings';
import type { GlobalSettings, HouseholdCommitment, Plan } from '@/types/chart';

const recordKeys = new Set([
  'proposalId', 'label', 'kind', 'status', 'effectiveDate', 'endDate', 'channel', 'sourceId',
  'destinationAccountId', 'goalId', 'grossMonthly', 'matchMonthly', 'preTax', 'marginalRate',
  'observedNet', 'allocation', 'payrollCeiling', 'employeeCeiling',
]);
const classes = ['cash', 'equity', 'bond', 'crypto'];
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const amount = (value: unknown): value is number => typeof value === 'number' &&
  Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER / 100;
const documentId = (value: unknown): value is string => text(value) && !value.includes('/') &&
  value !== '.' && value !== '..';

function date(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateRecord(value: unknown): asserts value is HouseholdCommitment {
  if (!object(value) || Object.keys(value).some(key => !recordKeys.has(key)) ||
      !text(value.proposalId) || !text(value.label) || !text(value.sourceId) ||
      !['deposit', 'debt', 'liquidity', 'withdrawal', 'job'].includes(value.kind as string) ||
      !['active', 'reversed'].includes(value.status as string) ||
      !['bank', 'payroll'].includes(value.channel as string) ||
      !date(value.effectiveDate) ||
      (value.endDate !== undefined && (!date(value.endDate) || value.endDate < value.effectiveDate)) ||
      !amount(value.grossMonthly) || value.grossMonthly <= 0 ||
      ['matchMonthly', 'observedNet', 'payrollCeiling', 'employeeCeiling'].some(key => value[key] !== undefined && !amount(value[key])) ||
      (value.marginalRate !== undefined && (!amount(value.marginalRate) || value.marginalRate >= 1)) ||
      (value.preTax !== undefined && typeof value.preTax !== 'boolean') ||
      ['destinationAccountId', 'goalId'].some(key => value[key] !== undefined && !documentId(value[key])) ||
      (value.allocation !== undefined && (!object(value.allocation) ||
        Object.keys(value.allocation).length !== classes.length ||
        classes.some(key => !amount((value.allocation as Record<string, unknown>)[key]))))) {
    throw new Error('Invalid commitment. Review its identity, dates and amounts.');
  }
}

// Stable across object key order and omitted optional fields, including nested
// settings and legacy plan details. Arrays retain their explicit order.
function canonical(value: unknown): string {
  function clean(item: unknown): unknown {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return item;
    if (typeof item === 'number' && Number.isFinite(item)) return item;
    if (Array.isArray(item)) return item.map(clean);
    if (object(item)) return Object.fromEntries(Object.keys(item).sort()
      .filter(key => item[key] !== undefined).map(key => [key, clean(item[key])]));
    throw new Error('Invalid settings or plan inputs. Review the household again.');
  }
  return JSON.stringify(clean(value));
}

function settingsVersion(settings: Record<string, unknown>): string {
  const defined = Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== undefined));
  return canonical({ ...defaultSettings, ...defined,
    commitments: settings.commitments === undefined ? [] : settings.commitments,
    commitmentVersion: settings.commitmentVersion === undefined ? 0 : settings.commitmentVersion });
}

function revision(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid commitment version. Reload the household.');
  }
  return value;
}

function identity(record: HouseholdCommitment): string {
  // A tombstone has the same identity as the original acceptance.
  return canonical({ ...record, status: undefined });
}

function planVersion(plan: Pick<Plan, 'id' | 'planName' | 'planType' | 'details' | 'membership' | 'sourcePlanId'>): string {
  return canonical({ id: plan.id, planName: plan.planName, planType: plan.planType,
    details: plan.details, membership: plan.membership, sourcePlanId: plan.sourcePlanId });
}

/** Save only a household commitment; never edit a scenario or place an order.
 * grossMonthly is the new monthly salary for jobs, a single amount for
 * withdrawals, and a recurring monthly amount for the other kinds. */
export async function saveCommitment({ scope, isCurrentScope, settings, plans, record, reverse = false }: {
  scope: ReturnType<typeof useFinanceScope>['scope'];
  isCurrentScope: () => boolean;
  settings: GlobalSettings;
  plans: Plan[];
  record: HouseholdCommitment;
  reverse?: boolean;
}) {
  const guard = () => {
    if (typeof isCurrentScope !== 'function' || !isCurrentScope()) {
      throw new Error('The profile changed. Review this household again.');
    }
  };
  if (!scope || scope.kind !== 'account' || !documentId(scope.uid) || scope.key !== `account:${scope.uid}`) {
    throw new Error('Sign in to an authenticated account to save a commitment.');
  }
  guard();
  if (!db) throw new Error('Cloud settings are unavailable. Try again when connected.');
  if (!object(settings) || !Array.isArray(plans) || typeof reverse !== 'boolean') {
    throw new Error('Invalid household inputs. Review the household again.');
  }
  validateRecord(record);
  if (!reverse && record.status !== 'active') throw new Error('Only an active commitment can be adopted.');

  // Capture inputs before yielding so a UI mutation cannot change the reviewed
  // payload or its expected baseline while a transaction is waiting/retrying.
  const proposed: HouseholdCommitment = JSON.parse(canonical(record));
  const expectedRevision = revision(settings.commitmentVersion);
  const expectedSettings = settingsVersion(settings);
  const sources = plans.filter(plan => plan.membership !== 'variant').map(plan => ({
    id: plan.id, version: planVersion(plan),
  }));
  const database = db;
  const uid = scope.uid;
  const settingsRef = doc(database, 'users', uid, 'settings', 'global');

  await runTransaction(database, async transaction => {
    // Firestore may invoke this callback repeatedly after a concurrent edit.
    const read = async (ref: ReturnType<typeof doc>) => {
      guard();
      const snapshot = await transaction.get(ref);
      guard();
      return snapshot;
    };
    const snapshot = await read(settingsRef);
    const current = snapshot.data() ?? {};
    const version = revision(current.commitmentVersion);
    const commitments: HouseholdCommitment[] = current.commitments === undefined ? [] : current.commitments;
    if (!Array.isArray(commitments) || commitments.length > 100) throw new Error('Invalid commitment history.');
    commitments.forEach(validateRecord);
    if (new Set(commitments.map(item => item.proposalId)).size !== commitments.length) {
      throw new Error('Conflicting commitment IDs. Reload the household.');
    }
    const existing = commitments.find(item => item.proposalId === proposed.proposalId);
    if (existing && identity(existing) !== identity(proposed)) {
      throw new Error('A conflicting commitment already uses this proposal ID.');
    }
    // Retry before revision/plan checks: a previous success may have changed
    // the revision, and a later reversal must never be resurrected by a retry.
    if (existing && (!reverse || existing.status === 'reversed')) return;
    if (reverse && !existing) throw new Error('The commitment to reverse no longer exists.');
    if (version !== expectedRevision || settingsVersion(current) !== expectedSettings) {
      throw new Error('Household settings changed. Review the latest household and retry.');
    }
    if (version === Number.MAX_SAFE_INTEGER) throw new Error('Commitment version limit reached.');

    if (!reverse) {
      if (commitments.length >= 100) throw new Error('The household commitment limit is 100, including reversals.');
      const ids = new Set<string>();
      for (const source of sources) {
        if (!documentId(source.id) || source.id === 'new' || ids.has(source.id)) {
          throw new Error('Invalid or duplicate source plans. Save and review the plans first.');
        }
        ids.add(source.id);
      }
      // All source reads share the transaction snapshot and precede its only write.
      await Promise.all(sources.map(async source => {
        const parent = await read(doc(database, 'users', uid, 'plans', source.id));
        if (!parent.exists()) throw new Error('A source plan was removed. Review the latest household.');
        const data = parent.data()!;
        const hasDetails = (value: unknown) => object(value) && Object.keys(value).length > 0;
        let details = hasDetails(data.details) ? data.details : data.formData;
        if (!hasDetails(details) && data.planType) {
          const nested = await read(doc(database, 'users', uid, 'plans', source.id, 'details', 'main'));
          details = nested.data();
        }
        const actual = planVersion({ id: source.id, planName: data.planName || 'Untitled Plan',
          planType: data.planType, details: hasDetails(details) ? details : {},
          membership: data.membership, sourcePlanId: data.sourcePlanId });
        if (actual !== source.version) throw new Error('A source plan changed. Review the latest household.');
      }));
    }
    guard();
    transaction.set(settingsRef, {
      commitments: reverse
        ? commitments.map(item => item.proposalId === proposed.proposalId ? { ...item, status: 'reversed' } : item)
        : [...commitments, proposed],
      commitmentVersion: version + 1,
    }, { merge: true });
  });
}
