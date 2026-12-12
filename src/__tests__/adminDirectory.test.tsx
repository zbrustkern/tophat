import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPage from '@/app/admin/page';
import { DemoModeProvider } from '@/contexts/DemoModeContext';

const services = vi.hoisted(() => ({
  uid: 'admin-a' as string | null,
  role: 'admin',
  listUsers: vi.fn(),
  updateRole: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => {
  const isCurrentUser = (uid: string | null) => uid === services.uid;
  return {
    useAuth: () => ({
      loading: false,
      role: services.role,
      user: services.uid ? { uid: services.uid, email: services.uid + '@example.test' } : null,
      isCurrentUser,
    }),
  };
});
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: (_functions: unknown, name: string) => {
    if (name === 'list_admin_users') return services.listUsers;
    if (name === 'update_user_role') return services.updateRole;
    throw new Error('Unexpected callable ' + name);
  },
}));

const customer = {
  id: 'customer-a',
  email: 'fixture-customer@example.test',
  role: 'free',
  joinedDate: '2026-01-15',
  lastActive: 'Never',
  plansCount: 0,
};

function confirmedUsers(...users: (typeof customer)[]) {
  return { data: { success: true, users } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(accept => { resolve = accept; });
  return { promise, resolve };
}

function AdminProvider({ children }: { children: ReactNode }) {
  return <DemoModeProvider>{children}</DemoModeProvider>;
}

function rowFor(email: string) {
  return within(screen.getByRole('row', { name: new RegExp(email) }));
}

beforeEach(() => {
  localStorage.clear();
  services.uid = 'admin-a';
  services.role = 'admin';
  services.listUsers.mockReset();
  services.updateRole.mockReset();
});

afterEach(cleanup);

describe('Account directory', () => {
  it('shows loading and a confirmed empty directory without simulated account or key actions', async () => {
    const list = deferred<ReturnType<typeof confirmedUsers>>();
    services.listUsers.mockReturnValueOnce(list.promise);
    render(<AdminPage />, { wrapper: AdminProvider });

    expect(screen.getByRole('status')).toHaveTextContent(/loading the account directory/i);
    expect(screen.queryByText('Accounts in Directory')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add account|generate key|redeem code/i })).not.toBeInTheDocument();

    await act(async () => { list.resolve(confirmedUsers()); });
    expect(screen.getByText('The server returned no accounts.')).toBeVisible();
    expect(screen.getByText('Accounts in Directory').parentElement).toHaveTextContent('0');
    expect(screen.queryByRole('row')).not.toBeInTheDocument();
  });

  it('distinguishes unsuccessful, malformed, and rejected reads from an empty list and retries', async () => {
    services.listUsers
      .mockResolvedValueOnce({ data: { success: false, message: 'Directory unavailable' } })
      .mockResolvedValueOnce({ data: { success: true } })
      .mockRejectedValueOnce(new Error('Administrative access required.'))
      .mockResolvedValueOnce(confirmedUsers(customer));

    render(<AdminPage />, { wrapper: AdminProvider });
    expect(await screen.findByRole('alert')).toHaveTextContent('Directory unavailable');
    expect(screen.queryByText('The server returned no accounts.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Directory' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid account directory');
    fireEvent.click(screen.getByRole('button', { name: 'Retry Directory' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Administrative access required.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry Directory' }));

    expect(await screen.findByText(customer.email)).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } });
    expect(screen.getByText('No accounts match that email search.')).toBeVisible();
    expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
    expect(services.listUsers).toHaveBeenCalledTimes(4);
  });

  it('leaves the last confirmed role in place on failure and verifies a successful retry', async () => {
    const roleResponse = deferred<{ data: { success: boolean } }>();
    const verification = deferred<ReturnType<typeof confirmedUsers>>();
    services.listUsers
      .mockResolvedValueOnce(confirmedUsers(customer))
      .mockReturnValueOnce(verification.promise);
    services.updateRole
      .mockResolvedValueOnce({ data: { success: false, message: 'Requested role denied.' } })
      .mockRejectedValueOnce(new Error('Role service offline.'))
      .mockReturnValueOnce(roleResponse.promise);

    render(<AdminPage />, { wrapper: AdminProvider });
    await screen.findByText(customer.email);
    function upgrade() {
      fireEvent.click(rowFor(customer.email).getByRole('button', { name: 'Upgrade to Paid' }));
    }

    upgrade();
    expect(await screen.findByRole('alert')).toHaveTextContent('Requested role denied.');
    expect(rowFor(customer.email).getByText('free')).toBeVisible();
    upgrade();
    expect(await screen.findByRole('alert')).toHaveTextContent('Role service offline.');
    expect(rowFor(customer.email).getByText('free')).toBeVisible();
    expect(services.listUsers).toHaveBeenCalledTimes(1);

    upgrade();
    expect(rowFor(customer.email).getByText('free')).toBeVisible();
    expect(rowFor(customer.email).getByRole('button', { name: 'Upgrade to Paid' })).toBeDisabled();
    expect(services.updateRole).toHaveBeenLastCalledWith({ userId: customer.id, role: 'paid' });
    await act(async () => { roleResponse.resolve({ data: { success: true } }); });
    expect(screen.queryByText('Role updated to paid for ' + customer.email + '.')).not.toBeInTheDocument();

    await act(async () => { verification.resolve(confirmedUsers({ ...customer, role: 'paid' })); });
    expect(screen.getByRole('status')).toHaveTextContent('Role updated to paid for ' + customer.email + '.');
    expect(rowFor(customer.email).getByText('paid')).toBeVisible();
  });

  it('keeps the backend-reported role when an accepted change does not change effective access', async () => {
    const bootstrapAdmin = { ...customer, role: 'admin' };
    services.listUsers.mockResolvedValue(confirmedUsers(bootstrapAdmin));
    services.updateRole.mockResolvedValueOnce({ data: { success: true, message: 'Role updated.' } });

    render(<AdminPage />, { wrapper: AdminProvider });
    await screen.findByText(customer.email);
    expect(rowFor(customer.email).getByRole('button', { name: 'Set Role to Paid' })).toBeVisible();
    fireEvent.click(rowFor(customer.email).getByRole('button', { name: 'Demote to Free' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The directory still reports the admin role');
    expect(rowFor(customer.email).getByText('admin')).toBeVisible();
    expect(screen.queryByText(/role updated to free/i)).not.toBeInTheDocument();
  });

  it('offers a directory retry when a confirmed mutation cannot be verified', async () => {
    services.listUsers
      .mockResolvedValueOnce(confirmedUsers(customer))
      .mockRejectedValueOnce(new Error('Directory temporarily unavailable.'))
      .mockResolvedValueOnce(confirmedUsers({ ...customer, role: 'paid' }));
    services.updateRole.mockResolvedValueOnce({ data: { success: true } });

    render(<AdminPage />, { wrapper: AdminProvider });
    await screen.findByText(customer.email);
    fireEvent.click(rowFor(customer.email).getByRole('button', { name: 'Upgrade to Paid' }));

    expect(await screen.findByText('The server accepted the request. Refresh the directory to verify the current role.')).toBeVisible();
    expect(screen.queryByText(/role updated to paid/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Directory' }));
    await screen.findByText(customer.email);
    expect(rowFor(customer.email).getByText('paid')).toBeVisible();
    expect(services.updateRole).toHaveBeenCalledTimes(1);
  });

  it('ignores a pending role response after an account change', async () => {
    const pending = deferred<{ data: { success: boolean } }>();
    const otherCustomer = { ...customer, id: 'customer-b', email: 'new-customer@example.test' };
    services.listUsers
      .mockResolvedValueOnce(confirmedUsers(customer))
      .mockResolvedValueOnce(confirmedUsers(otherCustomer));
    services.updateRole.mockReturnValueOnce(pending.promise);
    const { rerender } = render(<AdminPage />, { wrapper: AdminProvider });
    await screen.findByText(customer.email);
    fireEvent.click(rowFor(customer.email).getByRole('button', { name: 'Upgrade to Paid' }));

    services.uid = 'admin-b';
    rerender(<AdminPage />);
    expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
    expect(await screen.findByText(otherCustomer.email)).toBeVisible();
    await act(async () => { pending.resolve({ data: { success: true } }); });

    expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
    expect(screen.queryByText(/role updated/i)).not.toBeInTheDocument();
    expect(services.listUsers).toHaveBeenCalledTimes(2);
  });

  it('discards a pending list on entry into Demo and blocks list requests for Demo or guests', async () => {
    const list = deferred<ReturnType<typeof confirmedUsers>>();
    services.listUsers.mockReturnValueOnce(list.promise);
    const { unmount } = render(<AdminPage />, { wrapper: AdminProvider });

    fireEvent.click(screen.getByRole('button', { name: 'Activate Demo Profile' }));
    expect(screen.getByText('Exit demo mode to manage accounts.')).toBeVisible();
    await act(async () => { list.resolve(confirmedUsers(customer)); });
    expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
    expect(services.listUsers).toHaveBeenCalledTimes(1);
    unmount();

    localStorage.clear();
    services.uid = null;
    services.role = 'guest';
    render(<AdminPage />, { wrapper: AdminProvider });
    expect(screen.getByText('Access Restricted')).toBeVisible();
    expect(services.listUsers).toHaveBeenCalledTimes(1);
    expect(services.updateRole).not.toHaveBeenCalled();
  });
});
