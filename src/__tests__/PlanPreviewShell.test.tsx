import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlanPreview from '@/components/PlanPreview';
import type { Plan } from '@/types/chart';

vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: null }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: [] }) }));
vi.mock('@/hooks/usePlanCalculations', () => ({
  useIncomeCalculations: () => ({ calculateIncomeData: vi.fn() }),
  useSavingsCalculations: () => ({ calculateSavingsData: vi.fn() }),
  useCollegeCalculations: () => ({ calculateCollegeData: vi.fn() }),
}));
vi.mock('@/hooks/useBudgetCalculations', () => ({ useBudgetCalculations: () => ({ calculateBudgetData: vi.fn() }) }));
vi.mock('@/hooks/usePortfolioLogic', () => ({ usePortfolioLogic: () => ({ calculateRebalanceData: vi.fn() }) }));

const house: Plan = {
  id: 'house-long', planType: 'house', planName: 'A long family home plan for our next generation and their future',
  lastUpdated: new Date('2026-12-12T12:00:00Z'), details: { currentValue: 1234567, currentLoanBalance: 1000000 },
};
afterEach(() => vi.restoreAllMocks());

describe('plan preview links and separate actions', () => {
  it('offers a real named link and complete large amounts', () => {
    render(<PlanPreview plan={house} />);
    expect(screen.getByRole('link', { name: `Open ${house.planName}` })).toHaveAttribute('href', '/house?plan=house-long');
    expect(screen.getByText(house.planName)).toBeVisible();
    expect(screen.getByText('$1,234,567')).toBeVisible();
    expect(screen.getByText('$1,000,000')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps deletion outside the link and names the affected plan before deleting', () => {
    const onDelete = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<PlanPreview plan={house} onDelete={onDelete} />);
    const deletion = screen.getByRole('button', { name: `Delete ${house.planName}` });
    expect(deletion.closest('a')).toBeNull();
    fireEvent.click(deletion);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining(house.planName));
    expect(onDelete).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(deletion);
    expect(onDelete).toHaveBeenCalledWith(house.id);
  });

  it('keeps unsupported plan types static', () => {
    render(<PlanPreview plan={{ ...house, planType: 'debt' } as unknown as Plan} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('No editor is available for this plan type.')).toBeVisible();
  });
});
