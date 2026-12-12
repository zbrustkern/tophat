// types/chart.ts

export interface GlobalIncome {
  payorId: string;
  amount: number;
}

// Percentages are expressed in percentage points. Targets divide non-cash investments.
export type InvestmentClass = 'equity' | 'bond' | 'crypto';
export interface ContributionPolicy {
  weights: Record<InvestmentClass, number>;
  band: number;
  excluded: InvestmentClass[];
}
export interface HouseholdPolicy extends ContributionPolicy {
  cashPercent: number;
  // Household location rules may restrict a class in specific wrappers.
  locations: { asset: InvestmentClass; wrapper: NonNullable<RebalanceDetails['taxType']> }[];
}

export interface HouseholdCommitment {
  proposalId: string;
  label: string;
  kind: 'deposit' | 'debt' | 'liquidity' | 'withdrawal' | 'job';
  status: 'active' | 'reversed';
  effectiveDate: string;
  endDate?: string;
  channel: 'bank' | 'payroll';
  sourceId: string;
  destinationAccountId?: string;
  goalId?: string;
  grossMonthly: number;
  matchMonthly?: number;
  preTax?: boolean;
  marginalRate?: number;
  observedNet?: number;
  payrollCeiling?: number;
  employeeCeiling?: number;
  allocation?: Record<'cash' | InvestmentClass, number>;
}

export interface GlobalSettings {
  commitments?: HouseholdCommitment[];
  commitmentVersion?: number;
  householdPolicy?: HouseholdPolicy;
  goalShares?: { accountId: string; goalId: string; share: number }[];
  taxRate: number;
  returnRate: number;
  withdrawalRate: number;
  inflationRate: number;
  currentAge: number;
  retirementAge: number;
  payors: string[]; // e.g., ['Zeke', 'Natalie', 'Joint']
  incomes: GlobalIncome[];
  filingStatus?: 'Single' | 'MarriedJointly';
  stateOfResidence?: string;
  dependents?: number;
  holisticModeEnabled?: boolean;
  activePlans?: {
    incomePlanId?: string;
    incomePlanIds?: string[];
    // Deliberate income decisions, stored atomically with explicit selection.
    incomeReplacements?: IncomeReplacement[];
    savingsPlanId?: string; // Legacy
    savingsPlanIds?: string[]; // New
    collegePlanId?: string;
    collegePlanIds?: string[];
    budgetPlanId?: string;
    portfolioPlanId?: string;
    portfolioPlanIds?: string[];
    housePlanId?: string;
  };
}

// Plan Types
export type PlanType = 'income' | 'savings' | 'house' | 'car' | 'college' | 'debt' | 'rebalance' | 'budget' | 'inheritance';

export interface BasePlan {
  // Missing only on legacy documents. Saving a scenario never changes household membership.
  membership?: 'standalone' | 'baseline' | 'variant';
  sourcePlanId?: string;
  id: string;
  planName: string;
  planType: PlanType;
  lastUpdated: Date;  // Explicitly typed as Date
}

export interface DisasterConfig {
  active: boolean;
  type: string; // matches DisasterType (e.g. 'recession')
  startYear: number | 'random'; // relative year offset (e.g. 5 for year 5, or 'random')
}

// Income Plan Types
export type IncomeReplacement = {
  // Stable saved plan ID, independent of the source it substitutes for.
  entityId: string;
} & ({ mode: 'additional' } | {
  mode: 'portion';
  replacesEntityId: string;
  annualAmount: number;
} | {
  mode: 'whole';
  replacesEntityId: string;
});

export interface IncomeDetails {
  householdEstimate?: boolean;
  priorities?: ('retirement' | 'reserve' | 'home')[];
  currentAge?: number;
  timelineYears?: number;
  retirementTaxRate?: number;
  income: number;
  raiseRate: number;
  saveRate: number;
  balance: number;
  taxRate: number;
  returnRate: number;
  autoEscalateSavings?: boolean;
  escalationRate?: number;
  saveMode?: 'rate' | 'fixed';
  saveAmount?: number;
  withdrawalRate?: number;
  useGlobalSettings?: boolean;
  payorId?: string;
  employerMatchLimit?: number; // e.g., 0.05 (up to 5% of salary)
  employerMatchRate?: number; // e.g., 1.0 (100% match)
  disasterConfig?: DisasterConfig;
  taxType?: 'preTax' | 'postTax';
}

export interface IncomePlan extends BasePlan {
  planType: 'income';
  details: IncomeDetails;
}

export type IncomeChartData = {
  year: number;
  income: number;
  takeHome: number;
  raiseRate: number;
  saveRate: number;
  taxRate: number;
  netContribution: number;
  portfolioReturn: number;
  balance: number;
  capitalIncome: number;
  conservativeIncome: number;
  employerMatchAmount: number;
};

// Savings Goal Plan Types
export interface SavingsDetails {
  comparisonIncomeId?: string;
  priority?: 'retirement' | 'reserve' | 'home';
  goalType: 'income_stream' | 'target_amount';
  
  // For 'income_stream'
  desiredIncome?: number;
  plannedMonthlySavings?: number;
  currentAge?: number;
  retirementAge?: number;
  withdrawalRate?: number;
  futureTaxRateScenario?: 'current' | 'higher' | 'lower'; // for projection
  
  // For 'target_amount'
  targetAmount?: number;
  timelineYears?: number;
  
  // Common funding
  currentBalance: number;
  linkedPortfolioIds?: string[]; // Multiple portfolios can fund a single goal
  
  taxRate: number;
  returnRate: number;
  useGlobalSettings?: boolean;
  taxType?: 'preTax' | 'postTax';
}

export interface SavingsPlan extends BasePlan {
  planType: 'savings';
  details: SavingsDetails;
}

export type SavingsChartData = {
  year: number;
  age?: number;
  balance: number;
  targetBalance?: number;
  savingsRate: number;
  totalSaved: number;
  projectedIncome: number;
};

// College Plan Types
export interface CollegeDetails {
  calculationMode: 'goal' | 'contribution';
  targetDollarBasis?: 'today' | 'enrollment';
  tuitionInflationRate?: number;
  projectionDate?: string; // YYYY-MM-DD for a saved, dated scenario
  childAge: number;
  collegeAge: number;
  currentBalance: number;
  returnRate: number;
  targetAmount: number;
  monthlyContribution: number;
  useGlobalSettings?: boolean;
  taxType?: 'preTax' | 'postTax';
  linkedPortfolioIds?: string[]; // Multiple portfolios can fund a single goal
}

export interface CollegePlan extends BasePlan {
  planType: 'college';
  details: CollegeDetails;
}

export type CollegeChartData = {
  date?: string;
  age: number;
  balance: number;
  totalContributions: number;
  projectedCost: number;
};

export interface Asset {
  id: string;
  symbol: string;
  type: 'cash' | 'equity' | 'bond' | 'crypto';
  price: number;
  shares: number;
  targetAllocation?: number; // Target percentage of the non-cash holdings (e.g. 0.5 for 50%)
  riskTier?: 'core' | 'growth' | 'speculative';
}

// Rebalance Plan Types
export interface RebalanceDetails {
  contributionPolicy?: ContributionPolicy;
  currentCash: number;
  currentEquity: number;
  targetAnnualReturn: number;
  initialPrincipal: number;
  monthlyContribution: number;
  mockVix: number;
  cashTarget?: number;
  speculativeCap?: number;
  useVixOverlay?: boolean;
  cashFloor?: number;
  monthsElapsed: number; // Keep for backward compatibility/fallback
  startDate?: string;    // YYYY-MM-DD
  assets?: Asset[];
  institution?: string;
  taxType?: 'preTax' | 'postTax' | 'taxable' | 'crypto' | '529';
  portfolioPurpose?: 'Core Wealth' | 'Play Money' | 'Cash Reserve';
}

export interface RebalancePlan extends BasePlan {
  planType: 'rebalance';
  details: RebalanceDetails;
}

// Budget Plan Types
export interface BudgetLineItem {
  id: string;
  payorId: string; // References a string in GlobalSettings.payors
  bill: string;
  company: string;
  category: string;
  notes?: string;
  monthlyAmount: number;
  // Explicit attribution of an employee deduction already included in net pay.
  // Identity uses the income plan's stable source ID, never its label or amount.
  payrollTransferId?: string;
}

export interface BudgetDetails {
  monthlyTakeHome?: number;
  includeHousing?: boolean;
  lineItems: BudgetLineItem[];
  useGlobalSettings?: boolean;
}

export interface BudgetPlan extends BasePlan {
  planType: 'budget';
  details: BudgetDetails;
}

// House Plan Types
export interface HouseDetails {
  status: 'owned'; 
  
  // For 'owned'
  currentValue?: number;
  originalLoanAmount?: number;
  currentLoanBalance?: number;
  interestRate?: number;
  remainingTermMonths?: number;
  
  // Common
  annualPropertyTaxRate?: number; 
  state?: string; 
  annualHomeInsurance?: number;
  annualMaintenance?: number;
  appreciationRate?: number; 
  
  // Scenarios
  extraMonthlyPayment?: number;
  refinanceRate?: number;
  refinanceTermMonths?: number;

  // Advanced Property Tax
  useAdvancedPropertyTax?: boolean;
  assessmentRatio?: number; 
  homesteadExemption?: number; 
  localTaxRate?: number; 

  linkedPortfolioIds?: string[]; // Multiple portfolios can fund a single goal
}

export interface HousePlan extends BasePlan {
  planType: 'house';
  details: HouseDetails;
}

// Inheritance Plan Types (Placeholder)
export interface InheritanceDetails {
  placeholder?: boolean;
}

export interface InheritancePlan extends BasePlan {
  planType: 'inheritance';
  details: InheritanceDetails;
}

// Union type for all plans
export type Plan = IncomePlan | SavingsPlan | CollegePlan | RebalancePlan | BudgetPlan | HousePlan | InheritancePlan;

// Optional: You might want to add these helper types for future use
export type PlanDetails = IncomeDetails | SavingsDetails | CollegeDetails | RebalanceDetails | BudgetDetails | HouseDetails | InheritanceDetails;
export type ChartData = IncomeChartData | SavingsChartData | CollegeChartData;
