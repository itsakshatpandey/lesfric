import { resolve } from 'node:path';
import express, { Router } from 'express';

/** Serves the built web app. Any other page address gets index.html, for the client router. */
export function createWebRouter(dir: string): Router {
  const root = resolve(dir);
  const router = Router();
  router.use(express.static(root));
  router.use((req, res, next) => {
    const isPage = req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts('html');
    if (isPage) res.sendFile('index.html', { root });
    else next();
  });
  return router;
}
