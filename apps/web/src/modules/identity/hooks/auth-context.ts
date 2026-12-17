import { createContext, useContext } from 'react';
import type { AuthApi, User } from '../api/auth-api';

export type AuthState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User };

export interface AuthContextValue {
  state: AuthState;
  login: AuthApi['login'];
  register: AuthApi['register'];
  logout: AuthApi['logout'];
  updateMe: AuthApi['updateMe'];
  changePassword: AuthApi['changePassword'];
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

export function useUser(): User {
  const { state } = useAuth();
  if (state.status !== 'signedIn') throw new Error('useUser needs a signed-in user');
  return state.user;
}
