import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AuthModal } from '@/components/AuthModal';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ setRole: vi.fn() }) }));
vi.mock('@/lib/firebase/auth', () => ({ signInWithGoogle: vi.fn(), signInWithEmail: vi.fn(), signUpWithEmail: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ confirmPlanNavigation: () => true }));
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(), httpsCallable: vi.fn() }));

it('names the dialog and fields, contains keyboard focus, closes with Escape and restores the trigger', () => {
  const close = vi.fn();
  const trigger = document.createElement('button');
  document.body.append(trigger);
  trigger.focus();
  const view = render(<AuthModal isOpen onClose={close}/>);
  const dialog = screen.getByRole('dialog', { name: 'Tophat Financial' });
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  const first = within(dialog).getByRole('button', { name: 'Close sign in' });
  expect(first).toHaveFocus();
  expect(screen.getByLabelText('Email Address')).toHaveAttribute('autocomplete', 'email');
  expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  const submit = within(dialog).getAllByRole('button', { name: 'Sign In' }).at(-1)!;
  expect(submit).toHaveFocus();
  fireEvent.keyDown(submit, { key: 'Tab' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
  view.rerender(<AuthModal isOpen={false} onClose={close}/>);
  expect(trigger).toHaveFocus();
  trigger.remove();
});

it('offers the pilot only for sign-in alongside standard credentials when enabled', () => {
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'planner-cac2a');
  vi.stubEnv('NEXT_PUBLIC_NOTZEKE_SIGNIN', 'enabled');
  try {
    const view = render(<AuthModal isOpen onClose={vi.fn()}/>);
    expect(screen.getByRole('button', { name: 'Continue with NotZeke' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(screen.queryByRole('button', { name: 'Continue with NotZeke' })).toBeNull();
    view.unmount();
  } finally { vi.unstubAllEnvs(); }
});
