import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import Link from 'next/link';
import { type EditorPlanType, plannerPaths, planHref } from '@/hooks/usePlanNavigation';
import { ChevronRight, Trash2 } from 'lucide-react';
import { IncomeChart } from '@/components/IncomeChart';
import { SavingsChart } from '@/components/SavingsChart';
import { CollegeChart } from '@/components/CollegeChart';
import { useIncomeCalculations, useSavingsCalculations, useCollegeCalculations } from '@/hooks/usePlanCalculations';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { usePortfolioLogic } from '@/hooks/usePortfolioLogic';
import { useSettings } from "@/contexts/SettingsContext";
import { usePlans } from "@/contexts/PlansContext";
import { Plan, IncomePlan, SavingsPlan, CollegePlan, RebalancePlan, BudgetPlan } from '@/types/chart';

interface PlanPreviewProps {
  plan: Plan;
  onDelete?: (planId: string) => void;
}

const PlanPreview = ({ plan, onDelete }: PlanPreviewProps) => {
  const { calculateIncomeData } = useIncomeCalculations();
  const { calculateSavingsData } = useSavingsCalculations();
  const { calculateCollegeData } = useCollegeCalculations();
  const { calculateRebalanceData } = usePortfolioLogic();
  const { calculateBudgetData } = useBudgetCalculations();
  const { settings } = useSettings();
  const { plans } = usePlans();
  
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatDate = (date: Date | null) => {
    if (!date || !Number.isFinite(date.getTime())) return 'Never';
    
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  };

  const planPath = Object.hasOwn(plannerPaths, plan.planType) ? plannerPaths[plan.planType as EditorPlanType] : undefined;
  const href = planPath ? planHref(planPath, '', plan.id) : undefined;

  // Calculate preview data
  const getPreviewData = () => {
    if (plan.planType === 'income') {
      const data = calculateIncomeData(plan as IncomePlan, settings);
      const isFixed = plan.details.saveMode === 'fixed';
      return {
        chart: data.length > 0 ? <IncomeChart chartData={data} isThumbnail /> : null,
        mainValue: formatCurrency(plan.details.income),
        mainLabel: 'Current Income',
        secondaryValue: isFixed 
          ? formatCurrency(plan.details.saveAmount ?? 20000)
          : `${((plan.details.saveRate ?? 0.20) * 100).toFixed(0)}%`,
        secondaryLabel: isFixed ? 'Savings Amount' : 'Savings Rate'
      };
    } else if (plan.planType === 'savings') {
      const savingsPlan = plan as SavingsPlan;
      const { chartData, error } = calculateSavingsData(savingsPlan, settings, plans);
      const isTargetAmount = savingsPlan.details.goalType === 'target_amount' ||
        (!savingsPlan.details.goalType && savingsPlan.details.desiredIncome === undefined && savingsPlan.details.targetAmount !== undefined);
      return {
        message: error,
        chart: chartData.length > 0 ? <SavingsChart chartData={chartData} isThumbnail /> : null,
        mainValue: formatCurrency(isTargetAmount ? (savingsPlan.details.targetAmount ?? 0) : (savingsPlan.details.desiredIncome ?? 0)),
        mainLabel: isTargetAmount ? 'Target Amount' : 'Target Income',
        secondaryValue: isTargetAmount ? (savingsPlan.details.timelineYears ?? 5) : (savingsPlan.details.retirementAge ?? 65),
        secondaryLabel: isTargetAmount ? 'Years' : 'Retirement Age'
      };
    } else if (plan.planType === 'college') {
      const { chartData, enrollmentBalance, requiredMonthlyContribution, error } = calculateCollegeData(plan as CollegePlan, settings, plans);
      const isForward = plan.details.calculationMode !== 'contribution';
      const amount = isForward ? enrollmentBalance : requiredMonthlyContribution;
      return {
        chart: chartData.length > 0 ? <CollegeChart chartData={chartData} isThumbnail /> : null,
        message: error,
        mainValue: amount === null || error ? '—' : formatCurrency(amount),
        mainLabel: isForward ? 'Balance at Enrollment' : 'Required Monthly Deposit',
        secondaryValue: plan.details.collegeAge ?? chartData.at(-1)?.age ?? '—',
        secondaryLabel: 'Enrollment Age'
      };
    } else if (plan.planType === 'house') {
      const { currentValue, currentLoanBalance } = plan.details;
      return {
        chart: null,
        mainValue: currentValue === undefined ? '—' : formatCurrency(currentValue),
        mainLabel: 'Home Value',
        secondaryValue: currentLoanBalance === undefined ? '—' : formatCurrency(currentLoanBalance),
        secondaryLabel: 'Loan Balance'
      };
    } else if (plan.planType === 'budget') {
      const budgetData = calculateBudgetData(plan as BudgetPlan, settings, plans);
      return {
        chart: (
          <div className="flex flex-col justify-center h-full bg-muted rounded-sm border p-3 space-y-3">
            <div className="flex flex-wrap justify-between items-end gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Annual Expenses</p>
                <p className="text-xl font-semibold text-foreground tabular-nums">
                  {formatCurrency(budgetData.waterfall.annualCoreBudget)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-muted-foreground">Net Cash Flow</p>
                <p className={`text-sm font-semibold ${budgetData.waterfall.netCashFlow >= 0 ? 'text-success' : 'text-error'}`}>
                  {formatCurrency(budgetData.waterfall.netCashFlow)}
                </p>
              </div>
            </div>
            <div className="w-full bg-secondary rounded-full h-2 mt-2">
              <div 
                className={`h-2 rounded-full ${budgetData.waterfall.netCashFlow >= 0 ? 'bg-success' : 'bg-error'}`}
                style={{ width: `${Math.min(100, Math.max(5, (budgetData.waterfall.annualCoreBudget / (budgetData.waterfall.takeHome || 1)) * 100))}%` }}
              ></div>
            </div>
          </div>
        ),
        mainValue: formatCurrency(budgetData.waterfall.annualCoreBudget / 12),
        mainLabel: 'Monthly Budget',
        secondaryValue: formatCurrency(budgetData.waterfall.takeHome / 12),
        secondaryLabel: 'Monthly Take Home'
      };
    } else if (plan.planType === 'rebalance') {
      const rebalancePlan = plan as RebalancePlan;
      const { amounts, valid, benchmark, difference } = calculateRebalanceData(rebalancePlan);
      return {
        chart: (
          <div className="flex h-full flex-col justify-center gap-3 rounded-sm border bg-muted p-3 text-sm text-foreground">
            <div>Growth benchmark <span className="block tabular-nums">{benchmark == null ? '—' : formatCurrency(benchmark)}</span></div>
            <div>Above / below path <span className="block tabular-nums">{difference == null ? '—' :
              (difference > 0 ? '+' : '') + formatCurrency(difference)}</span></div>
            <div>Cash <span className="block tabular-nums">{valid ? formatCurrency(amounts.cash) : '—'}</span></div>
          </div>
        ),
        mainValue: valid ? formatCurrency(amounts.total) : 'Check balances',
        mainLabel: 'Portfolio Value',
        secondaryValue: `${((rebalancePlan.details.targetAnnualReturn || 0) * 100).toFixed(1)}%`,
        secondaryLabel: 'Target Return'
      };
    }
    return null;
  };

  const preview = getPreviewData();

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete "${plan.planName}"? This action cannot be undone.`)) {
      if (onDelete) {
        onDelete(plan.id);
      }
    }
  };

  return (
    <Card className="w-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="break-words text-lg">
              {href ? (
                <Link href={href} aria-label={`Open ${plan.planName}`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                  <span className="min-w-0 break-words">{plan.planName}</span>
                  <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" />
                </Link>
              ) : plan.planName}
            </CardTitle>
            <CardDescription className="text-sm">
              Last updated: {formatDate(plan.lastUpdated)}
            </CardDescription>
            {plan.membership === 'variant' && <p className="text-sm text-muted-foreground">Saved variant</p>}
          </div>
          {onDelete && (
            <button type="button" onClick={handleDelete} aria-label={`Delete ${plan.planName}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              title="Delete Plan">
              <Trash2 aria-hidden="true" size={18} />
            </button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {preview ? (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-start gap-4">
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-2xl font-semibold tabular-nums">{preview.mainValue}</p>
                <p className="text-sm text-muted-foreground">{preview.mainLabel}</p>
              </div>
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-xl font-semibold tabular-nums">{preview.secondaryValue}</p>
                <p className="text-sm text-muted-foreground">{preview.secondaryLabel}</p>
              </div>
            </div>
            {preview.message && <p className="text-sm text-muted-foreground">{preview.message}</p>}
            {preview.chart && <div className={plan.planType === 'budget' || plan.planType === 'rebalance' ? "min-h-[100px] w-full" : "h-[100px] w-full"}>{preview.chart}</div>}
          </div>
        ) : <p className="text-sm text-muted-foreground">No editor is available for this plan type.</p>}
      </CardContent>
    </Card>
  );
};

export default PlanPreview;