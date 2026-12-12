import { Plan, GlobalSettings } from '@/types/chart';

export const DEMO_SETTINGS: GlobalSettings = {
  taxRate: 0.24,
  returnRate: 0.08,
  inflationRate: 0.025,
  currentAge: 38,
  retirementAge: 62,
  withdrawalRate: 0.04,
  filingStatus: 'MarriedJointly',
  stateOfResidence: 'TX',
  dependents: 2,
  payors: ['Alex', 'Sam', 'Joint'],
  incomes: [
    { payorId: 'Alex', amount: 180000 },
    { payorId: 'Sam', amount: 100000 }
  ],
  holisticModeEnabled: true,
  activePlans: {
    incomePlanId: 'demo-income',
    savingsPlanId: 'demo-savings',
    collegePlanIds: ['demo-college'],
    housePlanId: 'demo-house',
    portfolioPlanId: 'demo-rebalance',
    budgetPlanId: 'demo-budget'
  }
};

export const DEMO_PLANS: Plan[] = [
  {
    id: 'demo-income',
    planName: 'Household Income & Tax Strategy',
    planType: 'income',
    lastUpdated: new Date(),
    details: {
      useGlobalSettings: true,
      income: 280000,
      raiseRate: 0.03,
      saveRate: 0.20,
      balance: 150000,
      taxRate: 0.24,
      returnRate: 0.08,
      payorId: 'Joint'
    }
  },
  {
    id: 'demo-savings',
    planName: 'HYSA Emergency Reserve',
    planType: 'savings',
    lastUpdated: new Date(),
    details: {
      goalType: 'target_amount',
      useGlobalSettings: false,
      targetAmount: 60000,
      currentBalance: 45000,
      timelineYears: 1,
      returnRate: 0.05,
      taxRate: 0.24,
      taxType: 'postTax',
    }
  },
  {
    id: 'demo-college',
    planName: '529 Fund - Maya & Leo',
    planType: 'college',
    lastUpdated: new Date(),
    details: {
      calculationMode: 'goal',
      targetDollarBasis: 'enrollment',
      useGlobalSettings: false,
      targetAmount: 240000,
      currentBalance: 85000,
      childAge: 8,
      collegeAge: 18,
      returnRate: 0.07,
      monthlyContribution: 800
    }
  },
  {
    id: 'demo-house',
    planName: 'Primary Residence - Austin TX',
    planType: 'house',
    lastUpdated: new Date(),
    details: {
      status: 'owned',
      currentValue: 850000,
      currentLoanBalance: 450000,
      originalLoanAmount: 550000,
      interestRate: 0.035,
      remainingTermMonths: 228,
      appreciationRate: 0.04,
      annualPropertyTaxRate: 0.015,
      state: 'TX',
    }
  },
  {
    id: 'demo-rebalance',
    planName: 'Tactical Multi-Asset Portfolio',
    planType: 'rebalance',
    lastUpdated: new Date(),
    details: {
      currentCash: 100000,
      currentEquity: 1150000,
      targetAnnualReturn: 0.08,
      initialPrincipal: 1000000,
      monthlyContribution: 2000,
      mockVix: 15, cashTarget: .10, taxType: 'taxable',
      monthsElapsed: 36,
      assets: [
        { id: 'demo-vti', symbol: 'VTI', type: 'equity', riskTier: 'core', price: 250, shares: 2100 },
        { id: 'demo-vxus', symbol: 'VXUS', type: 'equity', riskTier: 'core', price: 60, shares: 3750 },
        { id: 'demo-bnd', symbol: 'BND', type: 'bond', riskTier: 'core', price: 75, shares: 3600 },
        { id: 'demo-btc', symbol: 'BTC', type: 'crypto', riskTier: 'speculative', price: 65000, shares: 2 },
        { id: 'demo-hysa', symbol: 'HYSA', type: 'cash', price: 1, shares: 100000 }
      ]
    }
  },
  {
    id: 'demo-budget',
    planName: 'Master Household Budget',
    planType: 'budget',
    lastUpdated: new Date(),
    details: {
      useGlobalSettings: true,
      lineItems: [
        { id: 'b1', payorId: 'Joint', bill: 'Mortgage Payment', company: 'Chase', category: 'housing', monthlyAmount: 2850 },
        { id: 'b2', payorId: 'Joint', bill: 'Preschool & Childcare', company: 'Bright Horizons', category: 'childcare', monthlyAmount: 2200 },
        { id: 'b3', payorId: 'Joint', bill: 'Groceries & Household', company: 'Costco & HEB', category: 'groceries', monthlyAmount: 1400 },
        { id: 'b4', payorId: 'Alex', bill: 'Auto & Health Insurance', company: 'USAA', category: 'insurance', monthlyAmount: 650 },
        { id: 'b5', payorId: 'Joint', bill: 'Utilities & Fiber', company: 'Austin Energy', category: 'utilities', monthlyAmount: 380 },
        { id: 'b6', payorId: 'Sam', bill: 'Dining & Entertainment', company: 'Credit Card Float', category: 'dining', monthlyAmount: 950 }
      ]
    }
  }
];
