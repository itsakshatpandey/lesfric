import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, LoginPage, RegisterPage, useAuth, type AuthApi } from '../modules/identity';
import { capture, chronicle, commit, connect, day } from '../modules/reflect';
import { Button } from '../shared/ui/Button';
import { ErrorNote } from '../shared/ui/ErrorNote';
import { Shell } from './Shell';
import s from './shell.module.css';

type Modules = {
  commit: Pick<commit.CommitDeps, 'api' | 'timeStats' | 'categories'>;
  chronicle: Pick<chronicle.ChronicleDeps, 'api'>;
  connect: Pick<connect.ConnectDeps, 'api'>;
  capture: Pick<capture.CaptureDeps, 'api' | 'categories' | 'goals'>;
  day: Pick<day.InsightsDeps, 'api'>;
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
      goalInsights: (goalId: string) => <day.GoalFeeling goalId={goalId} />,
    }),
    [modules.commit, timezone],
  );
  const chronicleDeps = useMemo(
    () => ({
      ...modules.chronicle,
      timezone,
      people: peopleSlots,
      TimerAction: capture.TimerActions,
    }),
    [modules.chronicle, timezone],
  );
  const connectDeps = useMemo(
    () => ({
      ...modules.connect,
      timezone,
      EntryEditor: chronicle.EntryEditor,
      Impressions: capture.Impressions,
      UsualFeeling: capture.UsualFeeling,
      Linked: capture.Linked,
    }),
    [modules.connect, timezone],
  );
  const captureDeps = useMemo(
    () => ({
      ...modules.capture,
      timezone,
      PeoplePicker: connect.PeoplePicker,
      InteractionPicker: connect.InteractionPicker,
      Nudge: day.Nudge,
    }),
    [modules.capture, timezone],
  );
  const insightsDeps = useMemo(() => ({ ...modules.day, timezone }), [modules.day, timezone]);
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
      <day.InsightsContext value={insightsDeps}>
        <capture.CaptureContext value={captureDeps}>
          <connect.ConnectContext value={connectDeps}>
            <chronicle.ChronicleContext value={chronicleDeps}>
              <commit.CommitContext value={commitDeps}>
                <Routes>
                  <Route element={<Shell actions={<chronicle.TimerWidget />} />}>
                    <Route path="/goals" element={<commit.GoalsPage />} />
                    <Route path="/goals/:id" element={<commit.GoalPage />} />
                    <Route path="/goals/:id/tree" element={<commit.GoalTreePage />} />
                    <Route path="/commit/calendar" element={<commit.CalendarPage />} />
                    <Route path="/commit/focus" element={<commit.FocusPage />} />
                    <Route path="/commit/tasks" element={<commit.TasksPage />} />
                    <Route path="/chronicle/*" element={<chronicle.ChroniclePage />} />
                    <Route path="/connect/*" element={<connect.ConnectPage />} />
                    <Route path="/capture/*" element={<capture.CapturePage />} />
                    <Route path="/reflect" element={<day.ReflectToday timezone={timezone} />} />
                    <Route path="/reflect/insights" element={<day.InsightsPage />} />
                    <Route path="/reflect/week/:date" element={<day.WeekPage />} />
                    <Route
                      path="/reflect/:date"
                      element={<day.ReflectPage timezone={timezone} />}
                    />
                    <Route path="*" element={<Navigate to="/chronicle" replace />} />
                  </Route>
                </Routes>
              </commit.CommitContext>
            </chronicle.ChronicleContext>
          </connect.ConnectContext>
        </capture.CaptureContext>
      </day.InsightsContext>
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
