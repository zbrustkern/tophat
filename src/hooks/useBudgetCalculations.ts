import type { BudgetPlan, BudgetLineItem, GlobalSettings, Plan } from '@/types/chart';
import { selectHousehold } from '@/lib/householdSelection';
import { annualCashFlow } from '@/lib/calculations/cashFlow';
import { projectIncome } from '@/lib/calculations/retirement';
import { calculateAnnualPropertyTax, monthlyPayment } from './useHouseCalculations';

export function useBudgetCalculations() {
  const calculateBudgetData = (plan: BudgetPlan, globalSettings: GlobalSettings | null, allPlans: Plan[], activePayorId?: string) => {
    const { lineItems = [] } = plan.details;
    
    // 1. Calculate Core Budget Expenses (Monthly -> Annual)
    const payorCount = Math.max(1, globalSettings?.payors?.filter(name => name !== 'Joint').length ?? 1);

    let filteredMonthlyExpenses = 0;
    lineItems.forEach((item) => {
      if (!activePayorId || activePayorId === 'All') {
        filteredMonthlyExpenses += item.monthlyAmount;
      } else if (item.payorId === activePayorId) {
        filteredMonthlyExpenses += item.monthlyAmount;
      } else if (!item.payorId || item.payorId === 'Joint') {
        // Joint expenses split equally among household payors
        filteredMonthlyExpenses += (item.monthlyAmount / payorCount);
      }
    });

    const totalHouseholdMonthlyExpenses = lineItems.reduce((sum, item) => sum + item.monthlyAmount, 0);
    const annualCoreBudget = filteredMonthlyExpenses * 12;

    const injectedLineItems: BudgetLineItem[] = [];

    const selected = selectHousehold(allPlans, globalSettings?.activePlans);
    const house = selected.house?.details;
    let housing = 0;
    const manualHousing = lineItems.some(item => /mortgage|rent|housing|property tax/i.test(item.bill));
    const includeHousing = plan.details.includeHousing ?? !manualHousing;
    if (house && manualHousing) {
      selected.issues.push(includeHousing ? 'Both your housing row and linked home are included. Check for duplicate payments.'
        : 'Using your housing row. Linked home costs are excluded.');
    }
    if (house?.status === 'owned' && includeHousing) {
      const monthly = monthlyPayment(house.currentLoanBalance ?? 0, house.interestRate ?? .05, house.remainingTermMonths ?? 360);
      const annualCosts = calculateAnnualPropertyTax(house) + (house.annualHomeInsurance ?? 0) + (house.annualMaintenance ?? 0);
      housing = (monthly + annualCosts / 12) / (!activePayorId || ['All', 'Joint'].includes(activePayorId) ? 1 : payorCount);
      injectedLineItems.push({
        id: 'auto-house-' + selected.house!.id, bill: 'Housing costs', company: 'Linked home',
        category: 'Housing', monthlyAmount: housing, payorId: 'Joint'
      });
    }

    const checks = selected.income.flatMap(plan => {
      const row = projectIncome(plan, globalSettings, new Date().getFullYear(), 1)[0];
      return row ? [{ plan, row }] : [];
    });
    const manual = plan.details.useGlobalSettings === false && plan.details.monthlyTakeHome !== undefined;
    if (manual && checks.length) {
      selected.issues.push('Using observed take-home pay. Update this amount after payroll changes or switch to modeled income.');
    } else if (!manual && checks.length) {
      if (globalSettings?.incomes?.some(inc => inc.amount && !checks.some(c => c.plan.details.payorId === inc.payorId))) {
        selected.issues.push('Only selected jobs count. Check whether these cover all baseline earners.');
      }
      if (checks.length > 1 && checks.some(c => c.plan.details.useGlobalSettings === false)) {
        selected.issues.push('Some jobs use individual tax estimates. Enable household assumptions on all jobs for a joint estimate.');
      }
    }
    if (checks.length < selected.income.length) selected.issues.push('Check the inputs for an incomplete Income plan.');
    const waterfall = annualCashFlow(checks, globalSettings, plan, annualCoreBudget + housing * 12, activePayorId);
    // A goal solver's required amount is never an instruction to move money.

    // 5. Calculate Float Maximization Metrics (Credit card 30-day grace period HYSA yield)
    // Non-housing expenses can typically be charged to cards and paid on statement due date (30-45 day float)
    let eligibleFloatMonthlySpend = 0;
    lineItems.forEach(item => {
      const catLower = (item.category || '').toLowerCase();
      const billLower = (item.bill || '').toLowerCase();
      if (!catLower.includes('housing') && !catLower.includes('house') && !billLower.includes('mortgage') && !billLower.includes('rent')) {
        eligibleFloatMonthlySpend += item.monthlyAmount;
      }
    });

    const hysaApy = 0.05; // 5.0% APY
    const retainedFloatBuffer = eligibleFloatMonthlySpend; // 30-day average cash buffer
    const annualFloatYield = retainedFloatBuffer * hysaApy;

    return {
      waterfall,
      includeHousing,
      issues: selected.issues,
      totalExpenses: totalHouseholdMonthlyExpenses,
      injectedLineItems,
      floatMetrics: {
        eligibleFloatMonthlySpend,
        retainedFloatBuffer,
        hysaApy,
        annualFloatYield
      }
    };
  };

  return { calculateBudgetData };
}
