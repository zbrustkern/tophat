import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBudgetCalculations } from '../useBudgetCalculations';
import { BudgetPlan, GlobalSettings, Plan, IncomePlan, HousePlan } from '@/types/chart';

describe('useBudgetCalculations', () => {
  const mockGlobalSettings: GlobalSettings = {
    taxRate: 0.24,
    returnRate: 0.08,
    withdrawalRate: 0.04,
    inflationRate: 0.03,
    currentAge: 30,
    retirementAge: 65,
    payors: ['N', 'Z'],
    incomes: [
      { payorId: 'N', amount: 100000 },
      { payorId: 'Z', amount: 0 }
    ],
    activePlans: {
      incomePlanId: 'income1'
    }
  };

  const mockBudgetPlan: BudgetPlan = {
    id: 'budget1',
    planName: 'Household Budget',
    planType: 'budget',
    lastUpdated: new Date(),
    details: {
      useGlobalSettings: true,
      lineItems: [
        { id: '1', payorId: 'N', bill: 'Mortgage', company: 'Bank', category: 'House', monthlyAmount: 2000 },
        { id: '2', payorId: 'N', bill: 'Groceries', company: 'Store', category: 'Food', monthlyAmount: 500 }
      ]
    }
  };

  const mockIncomePlan: IncomePlan = {
    id: 'income1',
    planName: 'My Income',
    planType: 'income',
    lastUpdated: new Date(),
    details: {
      income: 100000,
      raiseRate: 0,
      saveRate: 0.1, // 10%
      balance: 0,
      taxRate: 0.24,
      returnRate: 0.07,
      useGlobalSettings: false,
      taxType: 'preTax',
      payorId: 'N'
    }
  };

  const mockHousePlanOwned: HousePlan = {
    id: 'house1',
    planName: 'Owned House',
    planType: 'house',
    lastUpdated: new Date(),
    details: {
      status: 'owned',
      currentLoanBalance: 300000,
      interestRate: 0.04,
      remainingTermMonths: 360,
      annualPropertyTaxRate: 0.02,
      currentValue: 400000,
      annualHomeInsurance: 1200,
      annualMaintenance: 2400
    }
  };

  const allPlans: Plan[] = [mockBudgetPlan, mockIncomePlan];

  it('should correctly calculate the waterfall data flow with active income plan', () => {
    const { result } = renderHook(() => useBudgetCalculations());
    const data = result.current.calculateBudgetData(mockBudgetPlan, mockGlobalSettings, allPlans);
    
    // Core Expenses: 2500/mo * 12 = 30000
    expect(data.totalExpenses).toBe(2500);
    expect(data.waterfall.annualCoreBudget).toBe(30000);
    
    // Gross Income = 100000
    expect(data.waterfall.grossIncome).toBe(100000);
    
    // Pre-Tax Savings = 10000 (10% of 100000)
    expect(data.waterfall.preTaxSavings).toBe(10000);
    
    // Taxes = 90000 * 0.24 = 21600
    expect(data.waterfall.taxes).toBe(21600);
    
    // Take Home = 100000 - 10000 - 21600 = 68400
    expect(data.waterfall.takeHome).toBe(68400);
    
    // Net Cash Flow = 68400 - 30000 = 38400
    expect(data.waterfall.netCashFlow).toBe(38400);
  });

  it('should fall back to global settings income if no active income plan', () => {
    const { result } = renderHook(() => useBudgetCalculations());
    const noActivePlansSettings = { ...mockGlobalSettings, activePlans: {} };
    // Pass only the budget plan so the auto-resolve doesn't pick up the income plan
    const data = result.current.calculateBudgetData(mockBudgetPlan, noActivePlansSettings, [mockBudgetPlan]);
    
    // Global incomes total: 100000
    expect(data.waterfall.grossIncome).toBe(100000);
    expect(data.waterfall.preTaxSavings).toBe(0);
    
    // Taxes = 100000 * 0.24 = 24000
    expect(data.waterfall.taxes).toBe(24000);
    
    // Take Home = 76000
    expect(data.waterfall.takeHome).toBe(76000);
    
    // Net Cash Flow = 76000 - 30000 = 46000
    expect(data.waterfall.netCashFlow).toBe(46000);
  });

  it('should include house plan expenses in the annual core budget if housePlanId is provided', () => {
    const { result } = renderHook(() => useBudgetCalculations());
    const settingsWithHouse = { 
      ...mockGlobalSettings, 
      activePlans: { housePlanId: 'house1', incomePlanId: 'income1' } 
    };
    const automatic = result.current.calculateBudgetData(mockBudgetPlan, settingsWithHouse, [...allPlans, mockHousePlanOwned]);
    expect(automatic.waterfall.annualCoreBudget).toBe(30000);
    expect(automatic.issues.join(' ')).toContain('housing row');
    const optedIn = { ...mockBudgetPlan, details: { ...mockBudgetPlan.details, includeHousing: true } };
    const data = result.current.calculateBudgetData(optedIn, settingsWithHouse, [...allPlans, mockHousePlanOwned]);

    // House costs: 
    // Mortgage payment: 300000 loan, 4% rate, 360 months -> ~1432.25/mo
    // Property tax: 400000 * 0.02 / 12 = ~666.67/mo
    // Insurance: 1200 / 12 = 100/mo
    // Maintenance: 2400 / 12 = 200/mo
    // Total house monthly cost: ~2398.92
    // Total annual house cost: ~28787
    
    // Core Expenses without house: 30000
    // Total Core Expenses: ~58787
    expect(data.waterfall.annualCoreBudget).toBeGreaterThan(58780);
    expect(data.waterfall.annualCoreBudget).toBeLessThan(58790);

    // All expense totals include the selected housing costs in the active view.
    expect(data.totalExpenses).toBeCloseTo(data.waterfall.annualCoreBudget / 12);
  });
});
