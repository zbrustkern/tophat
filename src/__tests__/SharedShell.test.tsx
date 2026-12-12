import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NavBar } from '@/components/NavBar';
import { PlanSelector } from '@/components/PlanSelector';
import { DEMO_PLANS } from '@/lib/demoEngine';

const fixture = vi.hoisted(() => ({
  pathname: '/college', role: 'free', holistic: true, demo: false,
  user: null as null | { email: string },
  scope: { kind: 'account', key: 'account:test' },
  plans: [] as typeof DEMO_PLANS, loading: false, error: null as string | null,
  push: vi.fn(), confirm: vi.fn(() => true),
}));
vi.mock('next/link', () => ({ default: ({ children, onClick, ...props }: ComponentProps<'a'>) => <a {...props} onClick={event => { onClick?.(event); event.preventDefault(); }}>{children}</a> }));
vi.mock('next/navigation', () => ({ usePathname: () => fixture.pathname, useRouter: () => ({ push: fixture.push }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: { holisticModeEnabled: fixture.holistic } }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: fixture.user, role: fixture.role }) }));
vi.mock('@/contexts/DemoModeContext', () => ({ useDemoMode: () => ({ isDemoMode: fixture.demo }) }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({ scope: fixture.scope }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => fixture }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ confirmPlanNavigation: fixture.confirm }));
vi.mock('@/lib/firebase/auth', () => ({ signInWithGoogle: vi.fn(), signOut: vi.fn() }));
vi.mock('@/components/AuthModal', () => ({ AuthModal: () => null }));
vi.mock('@/components/RedeemCodeModal', () => ({ RedeemCodeModal: () => null }));

beforeEach(() => {
  fixture.pathname = '/college'; fixture.role = 'free'; fixture.holistic = true; fixture.demo = false;
  fixture.user = null; fixture.scope = { kind: 'account', key: 'account:test' };
  fixture.plans = [...DEMO_PLANS]; fixture.loading = false; fixture.error = null;
  fixture.push.mockReset(); fixture.confirm.mockReset().mockReturnValue(true);
  window.history.replaceState(null, '', '/college?plan=demo-college&via=test#comparison');
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
});

function openNavigation() {
  const trigger = screen.getByRole('button', { name: 'Main menu' });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

describe('shared navigation', () => {
  it('keeps every destination, identifies the current page and distinguishes retirement questions', () => {
    fixture.role = 'admin';
    render(<NavBar />);
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    expect(nav.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
      '/dashboard', '/', '/income', '/budget', '/savings', '/college', '/house', '/tactical-allocation', '/wallet', '/airline-status', '/settings', '/admin',
    ]);
    expect(nav.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/college');
    expect(nav.getByRole('link', { name: /What could my current savings provide/ })).toHaveAttribute('href', '/income');
    expect(nav.getByRole('link', { name: /How much do I need to save/ })).toHaveAttribute('href', '/savings');
  });

  it('opens keyboard navigation and restores the menu trigger on Escape', () => {
    render(<NavBar />);
    const trigger = openNavigation();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    expect(within(nav).getAllByRole('link')[0]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument();
  });

  it('closes navigation after following a link or moving focus outside', () => {
    render(<><NavBar /><button>Planner input</button></>);
    const trigger = openNavigation();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Mobile navigation' })).getByRole('link', { name: 'College (529)' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    openNavigation();
    act(() => screen.getByRole('button', { name: 'Planner input' }).focus());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('names the account disclosure and returns focus when it closes', () => {
    fixture.user = { email: 'long-account-name@example.com' };
    render(<NavBar />);
    const trigger = screen.getByRole('button', { name: 'User account' });
    trigger.focus(); fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'User account' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close account menu' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('preserves classic mode and hides paid promotion for demo and paid profiles', () => {
    fixture.holistic = false; fixture.role = 'paid';
    const view = render(<NavBar />);
    expect(screen.queryByRole('link', { name: 'Master Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Redeem code/ })).not.toBeInTheDocument();
    fixture.role = 'free'; fixture.demo = true; view.rerender(<NavBar />);
    expect(screen.queryByRole('button', { name: /Redeem code/ })).not.toBeInTheDocument();
  });
});

describe('compact plan switcher', () => {
  it('has one creation action and guards a restarted draft without losing URL context', () => {
    window.history.replaceState(null, '', '/college?plan=new&via=test#comparison');
    render(<PlanSelector planType="college" currentPlanId={null} basePath="/college" />);
    expect(screen.getByRole('combobox', { name: 'Current plan' })).toHaveTextContent('Unsaved draft');
    expect(screen.getAllByRole('button', { name: 'New Plan' })).toHaveLength(1);
    fixture.confirm.mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'New Plan' }));
    expect(fixture.push).not.toHaveBeenCalled();
    fixture.confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'New Plan' }));
    expect(fixture.push).toHaveBeenCalledWith('/college?plan=new&via=test&draftId=1#comparison');
  });

  it('supports keyboard selection of saved plans and keeps a canceled switch in place', async () => {
    const college = DEMO_PLANS.find(plan => plan.planType === 'college')!;
    fixture.plans = [college, { ...college, id: 'second', planName: 'A very long college plan name for the next generation' }];
    const view = render(<PlanSelector planType="college" currentPlanId={college.id} basePath="/college" />);
    const trigger = screen.getByRole('combobox', { name: 'Current plan' });
    trigger.focus(); fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const option = await screen.findByRole('option', { name: /A very long college/ });
    fixture.confirm.mockReturnValue(false);
    act(() => option.focus()); fireEvent.keyDown(option, { key: 'Enter' });
    expect(fixture.push).not.toHaveBeenCalled();
    expect(trigger).toHaveTextContent(college.planName);
    await waitFor(() => expect(trigger).toHaveFocus());
    fixture.confirm.mockReturnValue(true);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const accepted = await screen.findByRole('option', { name: /A very long college/ });
    act(() => accepted.focus()); fireEvent.keyDown(accepted, { key: 'Enter' });
    expect(fixture.push).toHaveBeenCalledWith('/college?plan=second&via=test#comparison');
    view.rerender(<PlanSelector planType="college" currentPlanId="second" basePath="/college" />);
    expect(trigger).toHaveTextContent('A very long college plan name for the next generation');
  });

  it.each([['demo', 'Demo · Temporary edits'], ['guest', 'Guest · Tab only'], ['account', 'Your account']])('explains %s scope and draft safety', (kind, label) => {
    fixture.scope = { kind, key: kind };
    render(<PlanSelector planType="college" currentPlanId={null} basePath="/college" />);
    expect(screen.getByRole('combobox')).toHaveAccessibleDescription(`${label}. Switching asks before discarding edits.`);
  });

  it('distinguishes loading and failed plan lists from a new draft', () => {
    fixture.loading = true;
    const view = render(<PlanSelector planType="college" currentPlanId={null} basePath="/college" />);
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('combobox')).toHaveTextContent('Loading plans…');
    expect(screen.getByRole('button', { name: 'New Plan' })).toBeDisabled();
    fixture.loading = false; fixture.error = 'Load failed'; view.rerender(<PlanSelector planType="college" currentPlanId={null} basePath="/college" />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Plans unavailable');
  });
});
