'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { AlertTriangle, Eye, Search, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useDemoMode } from '@/contexts/DemoModeContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface UserRecord {
  id: string;
  email: string;
  role: string;
  joinedDate: string;
  lastActive: string;
}

type Directory =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; users: UserRecord[] };

type RoleChange = 'free' | 'paid';
type Notice = { kind: 'status' | 'alert'; message: string };

function isUserRecord(value: unknown): value is UserRecord {
  if (!value || typeof value !== 'object') return false;
  const user = value as Partial<UserRecord>;
  return typeof user.id === 'string' && !!user.id && typeof user.email === 'string' &&
    typeof user.role === 'string' && typeof user.joinedDate === 'string' && typeof user.lastActive === 'string';
}

function serverMessage(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function AdminConsole() {
  const { isCurrentScope } = useFinanceScope();
  const { toggleDemoMode } = useDemoMode();
  const [directory, setDirectory] = useState<Directory>({ state: 'loading' });
  const [searchTerm, setSearchTerm] = useState('');
  const [changingRole, setChangingRole] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const listRevision = useRef(0);
  const roleRequestPending = useRef(false);

  const loadUsers = useCallback(async () => {
    if (!isCurrentScope()) return null;
    const request = ++listRevision.current;
    setDirectory({ state: 'loading' });
    try {
      const listUsers = httpsCallable<void, { success?: boolean; users?: unknown; message?: unknown }>(
        getFunctions(), 'list_admin_users',
      );
      const { data } = await listUsers();
      if (data?.success !== true) throw new Error(serverMessage(data?.message, 'The server did not confirm the directory request.'));
      if (!Array.isArray(data.users) || !data.users.every(isUserRecord)) {
        throw new Error('The server returned an invalid account directory.');
      }
      if (!isCurrentScope() || request !== listRevision.current) return null;
      setDirectory({ state: 'ready', users: data.users });
      return data.users;
    } catch (error) {
      if (isCurrentScope() && request === listRevision.current) {
        setDirectory({
          state: 'error',
          message: error instanceof Error ? error.message : 'The directory could not be loaded.',
        });
      }
      return null;
    }
  }, [isCurrentScope]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  function refreshDirectory() {
    setNotice(null);
    void loadUsers();
  }

  async function handleUpdateRole(account: UserRecord, role: RoleChange) {
    if (!isCurrentScope() || roleRequestPending.current) return;
    roleRequestPending.current = true;
    setChangingRole(true);
    setNotice(null);
    try {
      const updateRole = httpsCallable<{ userId: string; role: RoleChange }, { success?: boolean; message?: unknown }>(
        getFunctions(), 'update_user_role',
      );
      const { data } = await updateRole({ userId: account.id, role });
      if (data?.success !== true) throw new Error(serverMessage(data?.message, 'The server did not confirm the role change.'));
      if (!isCurrentScope()) return;

      const users = await loadUsers();
      if (!isCurrentScope()) return;
      const current = users?.find(user => user.id === account.id);
      if (current?.role === role) {
        setNotice({ kind: 'status', message: `Role updated to ${role} for ${current.email}.` });
      } else {
        setNotice({
          kind: 'alert',
          message: current
            ? `The server accepted the request. The directory still reports the ${current.role} role for ${current.email}.`
            : 'The server accepted the request. Refresh the directory to verify the current role.',
        });
      }
    } catch (error) {
      if (isCurrentScope()) {
        const message = error instanceof Error ? error.message : 'The server did not confirm the role change.';
        setNotice({ kind: 'alert', message: `Could not confirm a role change for ${account.email}. ${message}` });
      }
    } finally {
      roleRequestPending.current = false;
      if (isCurrentScope()) setChangingRole(false);
    }
  }

  const users = directory.state === 'ready' ? directory.users : null;
  const search = searchTerm.trim().toLowerCase();
  const filteredUsers = users?.filter(user => user.email.toLowerCase().includes(search)) ?? [];
  const metrics = [
    { label: 'Accounts in Directory', value: users?.length },
    { label: 'Paid Accounts', value: users?.filter(user => user.role === 'paid').length },
    { label: 'Free Accounts', value: users?.filter(user => user.role === 'free').length },
  ];

  return (
    <main className="bg-deco-pattern min-h-screen space-y-8 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <ShieldCheck className="h-8 w-8" /> Admin Console
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage subscription access for existing accounts. License key issuance is unavailable here.</p>
        </div>
        <Button variant="outline" className="border-primary/40" onClick={() => toggleDemoMode(true)}>
          <Eye className="mr-2 h-4 w-4" /> Activate Demo Profile
        </Button>
      </header>

      {users && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {metrics.map(({ label, value }) => (
            <div key={label} className="rounded-sm border border-primary/20 bg-card p-4">
              <dt className="font-display text-sm uppercase tracking-widest text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-3xl font-bold text-primary">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <Card className="rounded-sm border border-primary/30 bg-card ">
        <CardHeader className="flex flex-col items-start justify-between gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 font-display text-xl text-primary">
              <Users className="h-5 w-5" /> User Account Directory
            </CardTitle>
            <CardDescription className="mt-1 text-sm text-muted-foreground">
              View account roles and change paid access.
            </CardDescription>
          </div>
          {directory.state === 'ready' && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {users && users.length > 0 && (
                <div className="relative min-w-36 flex-1">
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Search user email"
                    placeholder="Search user email"
                    value={searchTerm}
                    onChange={event => setSearchTerm(event.target.value)}
                    className="border-input bg-secondary pl-9 text-foreground"
                  />
                </div>
              )}
              <Button type="button" variant="outline" disabled={changingRole} onClick={refreshDirectory}>
                Refresh Directory
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-4 pt-6">
          {notice && (
            <p role={notice.kind} className={notice.kind === 'alert' ? 'text-sm text-error' : 'text-sm text-success'}>
              {notice.message}
            </p>
          )}
          {changingRole && <p role="status" className="text-sm text-muted-foreground">Verifying the role change…</p>}
          {directory.state === 'loading' && !changingRole && (
            <p role="status" className="text-sm text-muted-foreground">Loading the account directory…</p>
          )}
          {directory.state === 'error' && (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-error">Could not load the account directory. {directory.message}</p>
              <Button type="button" variant="outline" disabled={changingRole} onClick={refreshDirectory}>
                Retry Directory
              </Button>
            </div>
          )}
          {users?.length === 0 && <p className="text-sm text-muted-foreground">The server returned no accounts.</p>}
          {!!users?.length && filteredUsers.length === 0 && (
            <p className="text-sm text-muted-foreground">No accounts match that email search.</p>
          )}
          {filteredUsers.length > 0 && (
            <div className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" role="region" aria-label="User Account Directory" tabIndex={0}>
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 font-display text-sm uppercase tracking-widest text-muted-foreground">
                    <th scope="col" className="p-3">User Email</th>
                    <th scope="col" className="p-3">Role</th>
                    <th scope="col" className="p-3">Joined Date</th>
                    <th scope="col" className="p-3">Last Active</th>
                    <th scope="col" className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map(account => (
                    <tr key={account.id} className="transition-colors hover:bg-white/5">
                      <td className="p-3 font-medium text-foreground">{account.email}</td>
                      <td className="p-3">
                        <span className={`inline-flex items-center rounded border px-2 py-0.5 font-display text-sm font-semibold uppercase tracking-wider ${
                          account.role === 'admin' ? 'border-primary/40 bg-primary/20 text-primary' :
                          account.role === 'paid' ? 'border-emerald-500/40 bg-emerald-500/20 text-success' :
                          'border-input bg-secondary text-muted-foreground'
                        }`}>
                          {account.role}
                        </span>
                      </td>
                      <td className="p-3 text-muted-foreground">{account.joinedDate}</td>
                      <td className="p-3 text-muted-foreground">{account.lastActive}</td>
                      <td className="space-x-2 p-3 text-right">
                        {account.role !== 'paid' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={changingRole}
                            onClick={() => void handleUpdateRole(account, 'paid')}
                            className="min-h-11 h-auto border-emerald-500/40 font-display text-sm uppercase tracking-wider text-success hover:bg-emerald-500/10"
                          >
                            {account.role === 'admin' ? 'Set Role to Paid' : 'Upgrade to Paid'}
                          </Button>
                        )}
                        {account.role !== 'free' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={changingRole}
                            onClick={() => void handleUpdateRole(account, 'free')}
                            className="min-h-11 h-auto border-input font-display text-sm uppercase tracking-wider text-muted-foreground hover:bg-secondary"
                          >
                            Demote to Free
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

export default function AdminPage() {
  const { user, role } = useAuth();
  const { scope } = useFinanceScope();

  if (scope.kind === 'loading') return <p role="status">Checking account access…</p>;
  if (scope.kind === 'demo') return <p>Exit demo mode to manage accounts.</p>;
  if (scope.kind === 'account' && role === 'admin') return <AdminConsole key={scope.key} />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-deco-pattern p-8">
      <Card className="max-w-md rounded-sm border border-rose-500/30 bg-card text-center ">
        <CardHeader>
          <CardTitle className="flex items-center justify-center gap-2 font-display text-xl text-error">
            <AlertTriangle className="h-6 w-6" /> Access Restricted
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Sign in as an administrator to view the Admin Console.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{user?.email || 'Signed out'}</span> · <span className="uppercase text-primary">{role}</span>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
