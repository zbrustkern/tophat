'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { User, onAuthStateChanged } from '@/lib/firebase/auth';
import { auth } from '@/lib/firebase/clientApp';

import { UserRole, getUserRole } from '@/lib/licensing';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: UserRole;
  setRole: (role: UserRole) => void;
  isCurrentUser: (uid: string | null) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRoleState] = useState<UserRole>('guest');
  const currentUid = useRef<string | null>(null);

  useEffect(() => {
    let revision = 0;
    const unsubscribe = onAuthStateChanged(async (nextUser) => {
      const request = ++revision;
      currentUid.current = nextUser?.uid ?? null;
      setUser(nextUser);
      setRoleState('guest');
      setLoading(nextUser !== null);
      if (!nextUser) return;

      let nextRole = getUserRole(nextUser.email);
      if (nextRole === 'admin' && !nextUser.emailVerified) nextRole = 'paid';
      try {
        const token = await nextUser.getIdTokenResult(true);
        nextRole = (token.claims.role as UserRole | undefined) ?? nextRole;
      } catch (error) {
        console.error('Error reading Auth JWT Claims:', error);
      }
      if (request === revision) {
        setRoleState(nextRole);
        setLoading(false);
      }
    });

    return () => {
      revision++;
      unsubscribe();
    };
  }, []);

  const isCurrentUser = useCallback((uid: string | null) => (
    currentUid.current === uid && (!auth || (auth.currentUser?.uid ?? null) === uid)
  ), []);

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
  };

  return (
    <AuthContext.Provider value={{ user, loading, role, setRole, isCurrentUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
