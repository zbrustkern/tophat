import { useMemo, useRef } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { useWizard, type WizardState } from '@/components/onboarding/WizardProvider';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { useSettings } from '@/contexts/SettingsContext';
import { usePlans } from '@/contexts/PlansContext';
import { db } from '@/lib/firebase/clientApp';
import { planDocumentData } from '@/lib/firebase/planStorage';
import { valuePortfolio } from '@/lib/portfolioValue';
import type { BudgetLineItem, GlobalSettings, Plan, RebalanceDetails } from '@/types/chart';

const expenseLabels = {
  housing: ['Housing (extra)', 'Housing'], utilities: ['Utilities', 'Housing'],
  auto: ['Auto (extra)', 'Living'], food: ['Food & dining', 'Living'],
  insurance: ['Insurance & healthcare', 'Living'], kids: ['Kids, pets & other', 'Living'],
  discretionary: ['Discretionary', 'Discretionary']
};

function valid(value: number, label: string, min = 0, max = Number.MAX_VALUE) {
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Review ' + label + '.');
  return value;
}

function planName(name: string) {
  const value = name.trim();
  if (!value || value.length > 200) throw new Error('Each plan needs a name of 1 to 200 characters.');
  return value;
}

export function buildWizardPlans(state: WizardState, sessionId: string, startedAt: Date, settings: GlobalSettings | null): Plan[] {
  const years = valid(state.retirementAge - state.age, 'the years until retirement', 0, 120);
  valid(state.age, 'the current age', 0, 120);
  valid(state.retirementAge, 'the retirement age', 0, 120);
  if (!Number.isInteger(years)) throw new Error('Enter a whole number of years to retirement.');
  const saveRate = valid(state.savingsRate, 'the savings rate', 0, 1);
  const opening = valid(state.startingBalance, 'the starting balance');
  const taxRate = valid(settings?.taxRate ?? .24, 'the income tax rate', 0, 1);
  const returnRate = valid(settings?.returnRate ?? .07, 'the annual return', -1);
  if (returnRate === -1) throw new Error('The annual return must exceed −100%.');
  const withdrawalRate = valid(settings?.withdrawalRate ?? .04, 'the withdrawal rate', 0, 1);
  const base = { lastUpdated: startedAt, membership: 'standalone' as const };
  const id = (kind: string, key: string) => sessionId + '-' + kind + '-' + key;
  const incomes = state.incomes.length ? state.incomes : [{ id: 'primary', source: 'Primary income', amount: state.primaryIncome, expectedGrowth: state.raiseRate }];
  const plans: Plan[] = incomes.map((income, index) => ({
    ...base, id: id('income', income.id), planName: planName(income.source), planType: 'income',
    details: {
      income: valid(income.amount, 'annual income'), raiseRate: valid(income.expectedGrowth, 'income growth', -1),
      balance: index === 0 ? opening : 0, saveRate, taxRate, returnRate, withdrawalRate,
      taxType: 'preTax', autoEscalateSavings: state.autoEscalate, escalationRate: .01,
      timelineYears: years, useGlobalSettings: false
    }
  }));
  const lineItems: BudgetLineItem[] = [];
  for (const key of Object.keys(expenseLabels) as (keyof typeof expenseLabels)[]) {
    const amount = valid(state.budget[key], 'monthly ' + key + ' expenses');
    const [bill, category] = expenseLabels[key];
    if (amount > 0) lineItems.push({ id: key, bill, category, monthlyAmount: amount, company: '', notes: '', payorId: 'Joint' });
  }
  for (const debt of state.debts) {
    const payment = valid(debt.payment, 'the debt payment');
    valid(debt.balance, 'the debt balance');
    valid(debt.rate, 'the debt interest rate');
    if (payment > 0) lineItems.push({ id: debt.id, bill: planName(debt.name), category: debt.type === 'Mortgage' ? 'Housing' : 'Debt',
      company: '', notes: debt.type, monthlyAmount: payment, payorId: 'Joint' });
  }
  if (lineItems.length) plans.push({ ...base, id: id('budget', 'core'), planName: 'Core budget', planType: 'budget', details: { lineItems } });

  for (const account of state.assets) {
    const cashAccount = account.type === 'Checking' || account.type === 'Savings';
    const details: RebalanceDetails = {
      currentCash: 0, currentEquity: 0, initialPrincipal: 0, targetAnnualReturn: returnRate, monthlyContribution: 0,
      mockVix: 15, monthsElapsed: 0,
      assets: account.isPlaceholder ? [] : account.holdings.map(holding => ({
        id: holding.id, symbol: planName(holding.ticker), price: valid(holding.price, 'the holding price'),
        shares: valid(holding.shares, 'the share count'), type: cashAccount || holding.riskTier === 'cash' ? 'cash' : 'equity',
        ...(holding.riskTier === 'cash' || cashAccount ? {} : { riskTier: holding.riskTier })
      }))
    };
    const value = valuePortfolio(details);
    details.currentCash = value.cash;
    details.currentEquity = value.equity;
    details.initialPrincipal = valid(value.cash + value.equity, 'the account balance');
    plans.push({ ...base, id: id('asset', account.id), planName: planName(account.name), planType: 'rebalance', details });
  }

  for (const goal of state.goals) {
    const targetAmount = valid(goal.targetAmount ?? NaN, 'the savings target');
    const timelineYears = valid(goal.timelineYears ?? NaN, 'the goal date', 0, 120);
    if (!Number.isInteger(timelineYears)) throw new Error('Enter a whole number of years to the goal.');
    const linkedPortfolioIds = goal.linkedAssetIds.map(assetId => {
      if (!state.assets.some(a => a.id === assetId)) throw new Error('Review the accounts linked to ' + goal.name + '.');
      return id('asset', assetId);
    });
    const identity = { ...base, id: id('goal', goal.id), planName: planName(goal.name) };
    const funding = { currentBalance: 0, returnRate, linkedPortfolioIds, useGlobalSettings: false };
    if (goal.type === 'college') {
      const childAge = valid(goal.childAge ?? 0, 'the child’s age', 0, 120);
      const collegeAge = valid(childAge + timelineYears, 'the enrollment age', 0, 120);
      plans.push({ ...identity, planType: 'college', details: {
        ...funding, calculationMode: 'contribution', childAge, collegeAge,
        targetAmount, targetDollarBasis: 'enrollment', monthlyContribution: 0
      } });
    } else {
      const retirement = goal.type === 'income_stream';
      plans.push({ ...identity, planType: 'savings', details: {
        ...funding, taxRate,
        ...(retirement ? { goalType: 'income_stream', desiredIncome: targetAmount, currentAge: state.age,
          retirementAge: state.age + timelineYears, withdrawalRate } : { goalType: 'target_amount', targetAmount, timelineYears })
      } });
    }
  }
  return plans;
}

export function useWizardGenerator() {
  const { state, sessionId, startedAt } = useWizard();
  const { scope, isCurrentScope } = useFinanceScope();
  const { settings, loading: settingsLoading, error: settingsError } = useSettings();
  const { acceptSavedPlan } = usePlans();
  const submitting = useRef<Promise<void> | null>(null);
  const preview = useMemo(() => {
    try { return { plans: buildWizardPlans(state, sessionId, startedAt, settings), error: '' }; }
    catch (err) { return { plans: [], error: err instanceof Error ? err.message : 'Review your inputs.' }; }
  }, [state, sessionId, startedAt, settings]);

  async function generateAndSave() {
    if (scope.kind !== 'account' || !isCurrentScope() || !db) throw new Error('Sign in to save these plans.');
    if (settingsLoading || settingsError) throw new Error('Wait for your household settings to load before saving.');
    if (preview.error) throw new Error(preview.error);
    if (submitting.current) return submitting.current;
    const batch = writeBatch(db);
    for (const plan of preview.plans) {
      batch.set(doc(db, 'users', scope.uid, 'plans', plan.id), planDocumentData(plan, scope.uid));
    }
    const commit = batch.commit().then(() => {
      if (!isCurrentScope()) throw new Error('The profile changed while plans were saving.');
      preview.plans.forEach(acceptSavedPlan);
    });
    submitting.current = commit;
    try { await commit; } catch (error) {
      submitting.current = null;
      throw error;
    }
  }
  return { ...preview, generateAndSave, canSave: scope.kind === 'account' && !!db && !settingsLoading && !settingsError };
}
