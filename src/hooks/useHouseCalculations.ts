import type { GlobalSettings, HouseDetails, HousePlan } from '@/types/chart';
import { effectiveMonthlyRate } from '@/lib/math/schedule';

export interface HouseChartData {
  month: number;
  year: number;
  age: number;
  savingsBalance: number;
  targetBalance: number;
  principalBalance: number;
  homeValue: number;
  totalInterestPaid: number;
  equity: number;
  scenarioPrincipalBalance: number;
  scenarioTotalInterestPaid: number;
}

export function calculateAnnualPropertyTax(details: HouseDetails): number {
  const homeValue = details.currentValue || 0;
  let annualPropertyTax = homeValue * (details.annualPropertyTaxRate ?? 0.011);
  if (details.useAdvancedPropertyTax && details.assessmentRatio !== undefined && details.localTaxRate !== undefined) {
    const assessedValue = homeValue * details.assessmentRatio;
    const taxableValue = Math.max(0, assessedValue - (details.homesteadExemption || 0));
    annualPropertyTax = taxableValue * details.localTaxRate;
  }
  return annualPropertyTax;
}

export function monthlyPayment(principal: number, annualRate: number, months: number) {
  if (months <= 0 || principal <= 0) return 0;
  const rate = annualRate / 12;
  return rate === 0 ? principal / months : principal * rate / -Math.expm1(-months * Math.log1p(rate));
}

export function mortgageComparison(details: HouseDetails) {
  const principal = details.currentLoanBalance ?? 0;
  const baseTerm = details.remainingTermMonths ?? 360;
  const baseRate = details.interestRate ?? 0.05;
  const scenarioTerm = details.refinanceTermMonths ?? baseTerm;
  const scenarioRate = details.refinanceRate ?? baseRate;
  const extra = details.extraMonthlyPayment ?? 0;
  const termsValid = [baseTerm, scenarioTerm].every(term => Number.isInteger(term) && term >= (principal > 0 ? 1 : 0) && term <= 1200);
  const amountsValid = [principal, baseRate, scenarioRate, extra].every(value => Number.isFinite(value) && value >= 0);
  if (!termsValid || !amountsValid) return null;

  const basePayment = monthlyPayment(principal, baseRate, baseTerm);
  const scenarioPayment = monthlyPayment(principal, scenarioRate, scenarioTerm) + (principal > 0 ? extra : 0);
  if (!Number.isFinite(basePayment) || !Number.isFinite(scenarioPayment)) return null;
  return {
    principal, baseTerm, baseRate, scenarioTerm, scenarioRate, basePayment, scenarioPayment,
    hasScenario: details.refinanceRate !== undefined || details.refinanceTermMonths !== undefined || extra > 0,
  };
}

export function useHouseCalculations() {
  const calculateHouseData = (plan: HousePlan, settings: GlobalSettings | null, minimumMonths = 360): HouseChartData[] => {
    const mortgage = mortgageComparison(plan.details);
    const appreciation = plan.details.appreciationRate ?? 0.03;
    let homeValue = plan.details.currentValue ?? plan.details.currentLoanBalance ?? 0;
    if (!mortgage || !Number.isFinite(appreciation) || appreciation < -1 || !Number.isFinite(homeValue) || homeValue < 0) return [];
    const monthlyAppreciation = appreciation === -1 ? -1 : effectiveMonthlyRate(appreciation);
    const { principal, baseTerm, baseRate, scenarioTerm, scenarioRate, basePayment, scenarioPayment } = mortgage;
    const currentYear = new Date().getFullYear();
    const currentAge = settings?.currentAge ?? 30;
    const baseMonthlyRate = baseRate / 12;
    const scenarioMonthlyRate = scenarioRate / 12;
    let balance = principal;
    let scenarioBalance = principal;
    let interest = 0;
    let scenarioInterest = 0;
    const data: HouseChartData[] = [];
    const months = Math.max(baseTerm, scenarioTerm, Math.min(1200, minimumMonths));

    for (let month = 0; month <= months; month++) {
      if (![balance, scenarioBalance, homeValue, interest, scenarioInterest].every(Number.isFinite)) return [];
      data.push({
        month,
        year: currentYear + Math.floor(month / 12),
        age: currentAge + Math.floor(month / 12),
        savingsBalance: 0,
        targetBalance: 0,
        principalBalance: balance,
        homeValue,
        totalInterestPaid: interest,
        equity: homeValue - balance,
        scenarioPrincipalBalance: scenarioBalance,
        scenarioTotalInterestPaid: scenarioInterest,
      });
      const baseInterest = balance * baseMonthlyRate;
      const alternativeInterest = scenarioBalance * scenarioMonthlyRate;
      interest += baseInterest;
      scenarioInterest += alternativeInterest;
      balance = month + 1 >= baseTerm ? 0 : Math.max(0, balance + baseInterest - basePayment);
      scenarioBalance = month + 1 >= scenarioTerm ? 0 : Math.max(0, scenarioBalance + alternativeInterest - scenarioPayment);
      homeValue *= 1 + monthlyAppreciation;
    }
    return data;
  };
  return { calculateHouseData };
}
