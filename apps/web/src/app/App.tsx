import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, LoginPage, RegisterPage, useAuth, type AuthApi } from '../modules/identity';
import { Button } from '../shared/ui/Button';
import { ErrorNote } from '../shared/ui/ErrorNote';
import { Shell } from './Shell';
import s from './shell.module.css';

function AppRoutes() {
  const { state } = useAuth();
  // A new cache per signed-in user, so nothing of one account is shown to the next.
  const [queries] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10_000 } } }),
  );

  if (state.status === 'loading') return null;
  if (state.status === 'error') {
    return (
      <div className={s.center}>
        <ErrorNote error={state.error} />
        <Button
          onClick={() => {
            location.reload();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (state.status === 'signedOut') {
    queries.clear();
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return (
    <QueryClientProvider client={queries}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/goals" element={<div />} />
          <Route path="*" element={<Navigate to="/goals" replace />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}

export function App({ auth }: { auth: AuthApi }) {
  return (
    <AuthProvider api={auth}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
