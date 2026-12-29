import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthApi } from '../api/auth-api';
import { AuthContext, type AuthContextValue, type AuthState } from './auth-context';

export function AuthProvider({ api, children }: { api: AuthApi; children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const user = api.remembered();
    return user ? { status: 'signedIn', user } : { status: 'loading' };
  });

  useEffect(() => {
    let cancelled = false;
    api.restore().then(
      (user) => {
        if (!cancelled) setState(user ? { status: 'signedIn', user } : { status: 'signedOut' });
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error });
      },
    );
    const unsubscribe = api.onSignedOut(() => {
      setState({ status: 'signedOut' });
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [api]);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      login: async (input) => {
        const user = await api.login(input);
        setState({ status: 'signedIn', user });
        return user;
      },
      register: async (input) => {
        const user = await api.register(input);
        setState({ status: 'signedIn', user });
        return user;
      },
      logout: () => api.logout(),
      updateMe: async (patch) => {
        const user = await api.updateMe(patch);
        setState({ status: 'signedIn', user });
        return user;
      },
      changePassword: (input) => api.changePassword(input),
    }),
    [api, state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
