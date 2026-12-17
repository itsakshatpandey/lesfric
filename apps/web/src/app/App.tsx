import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, LoginPage, RegisterPage, useAuth, type AuthApi } from '../modules/identity';
import { capture, chronicle, commit, connect } from '../modules/reflect';
import { Button } from '../shared/ui/Button';
import { ErrorNote } from '../shared/ui/ErrorNote';
import { Shell } from './Shell';
import s from './shell.module.css';

type Modules = {
  commit: Pick<commit.CommitDeps, 'api' | 'timeStats' | 'categories'>;
  chronicle: Pick<chronicle.ChronicleDeps, 'api'>;
  connect: Pick<connect.ConnectDeps, 'api'>;
  capture: Pick<capture.CaptureDeps, 'api'>;
};

// Modules that show a bit of each other's UI are joined up here.
const peopleSlots: chronicle.PeopleSlots = {
  Picker: connect.PeoplePicker,
  Details: connect.InteractionFields as chronicle.PeopleSlots['Details'],
  TrackerAction: connect.NewInteractionButton,
};

function AppRoutes({ modules }: { modules: Modules }) {
  const { state } = useAuth();
  const timezone = state.status === 'signedIn' ? state.user.timezone : 'UTC';
  const commitDeps = useMemo(
    () => ({
      ...modules.commit,
      timezone,
      taskAction: (task: { id: string; name: string }) => <chronicle.StartTaskTimer task={task} />,
    }),
    [modules.commit, timezone],
  );
  const chronicleDeps = useMemo(
    () => ({ ...modules.chronicle, timezone, people: peopleSlots }),
    [modules.chronicle, timezone],
  );
  const connectDeps = useMemo(
    () => ({
      ...modules.connect,
      timezone,
      EntryEditor: chronicle.EntryEditor,
      Impressions: capture.Impressions,
      UsualFeeling: capture.UsualFeeling,
    }),
    [modules.connect, timezone],
  );
  const captureDeps = useMemo(
    () => ({ ...modules.capture, timezone, PeoplePicker: connect.PeoplePicker }),
    [modules.capture, timezone],
  );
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
      <capture.CaptureContext value={captureDeps}>
        <connect.ConnectContext value={connectDeps}>
          <chronicle.ChronicleContext value={chronicleDeps}>
            <commit.CommitContext value={commitDeps}>
              <Routes>
                <Route element={<Shell actions={<chronicle.TimerWidget />} />}>
                  <Route path="/goals" element={<commit.GoalsPage />} />
                  <Route path="/goals/:id" element={<commit.GoalPage />} />
                  <Route path="/goals/:id/tree" element={<commit.GoalTreePage />} />
                  <Route path="/chronicle/*" element={<chronicle.ChroniclePage />} />
                  <Route path="/connect/*" element={<connect.ConnectPage />} />
                  <Route path="/capture/*" element={<capture.CapturePage />} />
                  <Route path="*" element={<Navigate to="/goals" replace />} />
                </Route>
              </Routes>
            </commit.CommitContext>
          </chronicle.ChronicleContext>
        </connect.ConnectContext>
      </capture.CaptureContext>
    </QueryClientProvider>
  );
}

export function App({ auth, modules }: { auth: AuthApi; modules: Modules }) {
  return (
    <AuthProvider api={auth}>
      <BrowserRouter>
        <AppRoutes modules={modules} />
      </BrowserRouter>
    </AuthProvider>
  );
}
