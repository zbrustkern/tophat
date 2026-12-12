import type { BudgetLineItem, IncomePlan } from '@/types/chart';
import type { Paycheck } from './cashFlow';

export function employeePayrollTransferId(plan: IncomePlan) {
  return `payroll:${encodeURIComponent(plan.sourcePlanId || plan.id)}:employee`;
}

export type PayrollTransfer = {
  id: string;
  planId: string;
  name: string;
  payorId: string;
  monthlyAmount: number | null;
};

// Sources come from the household selection, including incomplete sources so an
// invalid or ambiguous selected job cannot resolve through a different paycheck.
export function resolveBudgetTransfers(items: BudgetLineItem[], sources: IncomePlan[], checks: Paycheck[]) {
  const transfers: PayrollTransfer[] = sources.map(plan => {
    const amount = checks.find(check => check.plan.id === plan.id)?.row.netContribution;
    return {
      id: employeePayrollTransferId(plan), planId: plan.id, name: plan.planName,
      payorId: plan.details.payorId || 'Joint',
      monthlyAmount: typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 ? amount / 12 : null,
    };
  });
  const used = new Set<string>();
  const rows = items.map(item => {
    const id = item.payrollTransferId;
    if (!id) return { status: 'independent' as const, item, issue: undefined, transfer: undefined, duplicate: false };
    const matches = transfers.filter(transfer => transfer.id === id);
    const transfer = matches.length === 1 ? matches[0] : undefined;
    let reason: string | undefined;
    if (item.id === 'monthly-estimate') reason = 'A total spending estimate cannot reference a payroll contribution';
    else if (!matches.length) reason = 'The referenced payroll source is missing or excluded';
    else if (matches.length > 1) reason = 'Multiple selected jobs have this payroll identity';
    else if (transfer?.monthlyAmount === null) reason = 'The referenced payroll contribution is unavailable';
    else if (item.payorId && item.payorId !== 'Joint' && item.payorId !== transfer?.payorId) reason = 'The bill payor differs from the payroll source';
    else if (!Number.isFinite(item.monthlyAmount) || item.monthlyAmount < 0 ||
      Math.abs(item.monthlyAmount - transfer!.monthlyAmount!) > .005) reason = 'The entered amount differs from the current employee contribution';
    if (reason) return {
      status: 'unresolved' as const, item, transfer, duplicate: false,
      issue: `“${item.bill || 'Unnamed bill'}”: ${reason}. The entered amount remains in bills until you correct or remove the reference.`,
    };
    const duplicate = used.has(id);
    used.add(id);
    return {
      status: 'attribution' as const, item, transfer: transfer!, duplicate,
      issue: duplicate ? `“${item.bill || 'Unnamed bill'}” repeats a payroll reference. This contribution is attributed once; neither reference adds a bill.` : undefined,
    };
  });
  return {
    transfers, rows,
    resolved: rows.every(row => row.status !== 'unresolved'),
    issues: rows.flatMap(row => row.issue ? [row.issue] : []),
    // Multiple display references never multiply the underlying contribution.
    attributed: rows.flatMap(row => row.status === 'attribution' && !row.duplicate && row.transfer ? [row.transfer] : []),
  };
}
