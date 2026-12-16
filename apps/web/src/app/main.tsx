import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHttpAuthApi } from '../modules/identity';
import '../shared/styles/global.css';
import { App } from './App';

// Composition root: concrete implementations are chosen here and injected downwards.
const auth = createHttpAuthApi('/api/v1');

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <App auth={auth} />
  </StrictMode>,
);
