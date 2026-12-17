import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHttpAuthApi } from '../modules/identity';
import { capture, chronicle, commit, connect, day } from '../modules/reflect';
import { createHttpClient } from '../shared/http/client';
import '../shared/styles/global.css';
import { App } from './App';
import { initTheme } from '../shared/lib/theme';

// Composition root: concrete implementations are chosen here and injected downwards.
const auth = createHttpAuthApi('/api/v1');
const http = createHttpClient('/api/v1', auth.tokens);
const chronicleApi = chronicle.createHttpChronicleApi(http);
const modules = {
  commit: {
    api: commit.createHttpCommitApi(http),
    timeStats: chronicle.createGoalStats(http),
    categories: () => chronicleApi.listCategories(),
  },
  chronicle: { api: chronicleApi },
  connect: { api: connect.createHttpConnectApi(http) },
  day: { api: day.createHttpInsightsApi(http) },
  capture: {
    api: capture.createHttpCaptureApi(http),
    categories: async () =>
      (await chronicleApi.listCategories()).map((c) => ({
        ...c,
        color: chronicle.categoryColors[c.color],
      })),
    goals: () => chronicleApi.listGoals(),
  },
};

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
initTheme();
createRoot(root).render(
  <StrictMode>
    <App auth={auth} modules={modules} />
  </StrictMode>,
);
