import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, LoginPage, RegisterPage, useAuth, type AuthApi } from '../modules/identity';
import * as collect from '../modules/collect';
import * as record from '../modules/record';
import * as reach from '../modules/reach';
import { GoalReport, StatsContext, StatsPage, WeekPatterns, type StatsApi } from '../modules/stats';
import { album, capture, chronicle, commit, connect, day } from '../modules/reflect';
import { forget, persist } from '../shared/lib/persist';
import { Button } from '../shared/ui/Button';
import { ErrorNote } from '../shared/ui/ErrorNote';
import { Shell } from './Shell';
import shell from './shell.module.css';
import s from './shell.module.css';

type Modules = {
  stats: StatsApi;
  album: album.AlbumApi;
  commit: Pick<commit.CommitDeps, 'api' | 'timeStats' | 'categories'>;
  chronicle: Pick<chronicle.ChronicleDeps, 'api'>;
  connect: Pick<connect.ConnectDeps, 'api'>;
  capture: Pick<capture.CaptureDeps, 'api' | 'categories' | 'goals'>;
  day: Pick<day.InsightsDeps, 'api'>;
  record: Pick<record.RecordDeps, 'api'>;
  reach: Pick<reach.ReachDeps, 'api'>;
  collect: Omit<collect.CollectDeps, 'timezone' | 'PeoplePicker'>;
};

function CommitStats({ timezone }: { timezone: string }) {
  return (
    <div className={shell.tabbed}>
      <commit.CommitTabs />
      <GoalReport timezone={timezone} />
    </div>
  );
}

// Modules that show a bit of each other's UI are joined up here.
const peopleSlots: chronicle.PeopleSlots = {
  Picker: connect.PeoplePicker,
  Details: connect.InteractionFields as chronicle.PeopleSlots['Details'],
  View: connect.InteractionDetailsView,
  TrackerAction: connect.NewInteractionButton,
};

function NewGoalSlot({
  initialName,
  onSaved,
  onClose,
}: {
  initialName: string;
  onSaved: (goalId: string) => void;
  onClose: () => void;
}) {
  return (
    <commit.NewGoalDialog
      parent={null}
      initialName={initialName}
      onClose={onClose}
      onSaved={(goal) => {
        onSaved(goal.id);
      }}
    />
  );
}

/** Chronicle, with Collect asking what distracted from each entry it saves. */
function ChronicleProvider({
  deps,
  children,
}: {
  deps: chronicle.ChronicleDeps;
  children: ReactNode;
}) {
  const { check, dialog } = collect.useEntryCheck();
  const value = useMemo(() => ({ ...deps, onSaved: check }), [deps, check]);
  return (
    <chronicle.ChronicleContext value={value}>
      {children}
      {dialog}
    </chronicle.ChronicleContext>
  );
}

function AppRoutes({ modules }: { modules: Modules }) {
  const { state } = useAuth();
  const timezone = state.status === 'signedIn' ? state.user.timezone : 'UTC';
  const commitDeps = useMemo(
    () => ({
      ...modules.commit,
      timezone,
      taskAction: (task: { id: string; name: string }) => <chronicle.StartTaskTimer task={task} />,
      goalInsights: (goalId: string) => (
        <>
          <day.GoalFeeling goalId={goalId} />
        </>
      ),
      goalNotes: (goalId: string) => <record.GoalNotes key={goalId} goalId={goalId} />,
    }),
    [modules.commit, timezone],
  );
  const chronicleDeps = useMemo(
    () => ({
      ...modules.chronicle,
      timezone,
      people: peopleSlots,
      TimerAction: capture.TimerActions,
      NewGoal: NewGoalSlot,
    }),
    [modules.chronicle, timezone],
  );
  const connectDeps = useMemo(
    () => ({
      ...modules.connect,
      PeopleGraph: day.WeekPeopleGraph,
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
      createTask: async (name: string) =>
        (await modules.commit.api.createTask(null, { kind: 'one_off', name })).id,
      FeelingGraph: day.WeekFeelingGraph,
      PeoplePicker: connect.PeoplePicker,
      InteractionPicker: connect.InteractionPicker,
      PersonNames: connect.PersonNames,
      InteractionNames: connect.InteractionNames,
      Nudge: day.Nudge,
    }),
    [modules.capture, modules.commit.api, timezone],
  );
  const recordDeps = useMemo(
    () => ({
      ...modules.record,
      goals: modules.capture.goals,
      createGoal: async (name: string) => {
        const made = await modules.commit.api.createGoal({ name });
        return { id: made.id, name: made.name, parentGoalId: made.parentGoalId };
      },
    }),
    [modules.record, modules.capture.goals, modules.commit.api],
  );
  const reachDeps = useMemo(
    () => ({
      ...modules.reach,
      createGoal: async (name: string) => {
        const made = await modules.commit.api.createGoal({ name });
        return { id: made.id };
      },
    }),
    [modules.reach, modules.commit.api],
  );
  const collectDeps = useMemo(
    () => ({ ...modules.collect, timezone, PeoplePicker: connect.PeoplePicker }),
    [modules.collect, timezone],
  );
  const insightsDeps = useMemo(() => ({ ...modules.day, timezone }), [modules.day, timezone]);
  // A new cache per signed-in user, so nothing of one account is shown to the next.
  const [queries] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 10_000,
            // What isn't on screen is kept for the day, to be shown while it is read again.
            gcTime: 24 * 3600_000,
            // Nothing is fetched in the background: a reload, or opening a page, gets what is new.
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      }),
  );

  const userId = state.status === 'signedIn' ? state.user.id : null;
  useEffect(() => (userId ? persist(queries, userId) : undefined), [queries, userId]);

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
    forget();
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
      <StatsContext value={modules.stats}>
        <collect.CollectContext value={collectDeps}>
          <album.AlbumContext value={modules.album}>
            <day.InsightsContext value={insightsDeps}>
              <capture.CaptureContext value={captureDeps}>
                <connect.ConnectContext value={connectDeps}>
                  <ChronicleProvider deps={chronicleDeps}>
                    <commit.CommitContext value={commitDeps}>
                      <record.RecordContext value={recordDeps}>
                        <reach.ReachContext value={reachDeps}>
                          <Routes>
                            <Route element={<Shell actions={<chronicle.TimerWidget />} />}>
                              <Route
                                path="/collect"
                                element={<Navigate to="/chronicle/collect" replace />}
                              />
                              <Route path="/stats" element={<StatsPage />} />
                              <Route path="/stats/:topic" element={<StatsPage />} />
                              <Route path="/goals" element={<commit.GoalsPage />} />
                              <Route path="/goals/:id" element={<commit.GoalPage />} />
                              <Route path="/goals/:id/tree" element={<commit.GoalTreePage />} />
                              <Route path="/commit/calendar" element={<commit.CalendarPage />} />
                              <Route path="/commit/focus" element={<commit.FocusPage />} />
                              <Route path="/commit/tasks" element={<commit.TasksPage />} />
                              <Route
                                path="/commit/stats"
                                element={<CommitStats timezone={timezone} />}
                              />
                              <Route
                                path="/chronicle/*"
                                element={
                                  <chronicle.ChroniclePage
                                    collect={{
                                      Link: collect.CollectLink,
                                      Page: collect.CollectPage,
                                    }}
                                  />
                                }
                              />
                              <Route path="/connect/*" element={<connect.ConnectPage />} />
                              <Route path="/capture/*" element={<capture.CapturePage />} />
                              <Route
                                path="/reflect"
                                element={<day.ReflectToday timezone={timezone} />}
                              />
                              <Route path="/reflect/insights" element={<day.InsightsPage />} />
                              <Route path="/reflect/plan" element={<day.PlanPage />} />
                              <Route
                                path="/reflect/week/:date"
                                element={
                                  <day.WeekPage
                                    sections={{
                                      goals: (week) => (
                                        <GoalReport week={week} timezone={timezone} />
                                      ),
                                      time: (week) => <chronicle.Stats week={week} />,
                                      feelings: (week) => <capture.FeelingsPage week={week} />,
                                      people: (week) => <connect.StatsPage week={week} />,
                                      patterns: (week) => <WeekPatterns week={week} />,
                                    }}
                                  />
                                }
                              />
                              <Route
                                path="/reflect/:date"
                                element={
                                  <day.ReflectPage
                                    timezone={timezone}
                                    notice={<record.ReviseNotice />}
                                  />
                                }
                              />
                              <Route path="/record/*" element={<record.RecordPage />} />
                              <Route path="/reach/*" element={<reach.ReachPage />} />
                              <Route path="*" element={<Navigate to="/chronicle" replace />} />
                            </Route>
                          </Routes>
                        </reach.ReachContext>
                      </record.RecordContext>
                    </commit.CommitContext>
                  </ChronicleProvider>
                </connect.ConnectContext>
              </capture.CaptureContext>
            </day.InsightsContext>
          </album.AlbumContext>
        </collect.CollectContext>
      </StatsContext>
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
