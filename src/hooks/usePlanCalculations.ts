import type { GlobalSettings, IncomePlan, Plan, SavingsPlan } from '@/types/chart';
import { calculateCollegeData } from '@/lib/calculations/college';
import { projectIncome, projectSavings } from '@/lib/calculations/retirement';

export { getEffectiveBalance } from '@/lib/calculations/retirement';

function calculateIncomeData(plan: IncomePlan, settings?: GlobalSettings | null) {
  return projectIncome(plan, settings, new Date().getFullYear());
}

function calculateSavingsData(plan: SavingsPlan, settings?: GlobalSettings | null, plans?: Plan[]) {
  return projectSavings(plan, settings, plans, new Date().getFullYear());
}

export function useIncomeCalculations() { return { calculateIncomeData }; }
export function useSavingsCalculations() { return { calculateSavingsData }; }
export function useCollegeCalculations() { return { calculateCollegeData }; }
