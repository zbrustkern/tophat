import type { RebalancePlan } from '@/types/chart';
import { portfolioModel } from '@/lib/calculations/portfolio';
import { todayDate } from '@/lib/calculations/college';

export function usePortfolioLogic() {
  function calculateRebalanceData(plan: RebalancePlan) {
    const result = portfolioModel(plan.details, todayDate());
    return { ...result, computedCash: result.amounts.cash, computedEquity: result.amounts.equity };
  }
  return { calculateRebalanceData };
}
