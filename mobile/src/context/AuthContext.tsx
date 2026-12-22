import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api } from '../api';
import { setSessionExpiredHandler } from '../api/client';
import { clearSession, loadSession, saveTokens, saveUser } from '../api/tokens';
import type { LoginRole, User } from '../types';

interface AuthValue {
  user: User | null;
  /** True while the stored session is being read at launch. */
  loading: boolean;
  signIn: (username: string, password: string, role: LoginRole) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const signOut = useCallback(async () => {
    setUser(null);
    await clearSession();
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => void signOut());
    loadSession()
      .then(setUser)
      .finally(() => setLoading(false));
  }, [signOut]);

  const signIn = useCallback(async (username: string, password: string, role: LoginRole) => {
    const { user: account, access, refresh } = await api.login(username, password, role);
    // The server refuses this too; never store a session for the wrong tab.
    if (account.is_staff !== (role === 'physician')) {
      throw new Error('Account type mismatch. Please select the correct tab.');
    }
    await saveTokens({ access, refresh });
    await saveUser(account);
    setUser(account);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signOut }), [user, loading, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
