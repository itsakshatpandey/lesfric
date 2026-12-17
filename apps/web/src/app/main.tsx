import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHttpAuthApi } from '../modules/identity';
import { capture, chronicle, commit, connect } from '../modules/reflect';
import { createHttpClient } from '../shared/http/client';
import '../shared/styles/global.css';
import { App } from './App';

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
  capture: { api: capture.createHttpCaptureApi(http) },
};

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <App auth={auth} modules={modules} />
  </StrictMode>,
);
