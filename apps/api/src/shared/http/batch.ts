import { BatchRequestSchema, type BatchResponse } from '@lesfric/contracts';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Router } from 'express';
import { UnauthenticatedError } from '../errors/app-error.js';
import { parseBody } from './validate.js';

/** Marks the requests a batch makes to this server. Random, so no client can claim it. */
const MARK = 'x-batched-read';
const secret = randomUUID();
export const isBatchedRead = (req: IncomingMessage) => req.headers[MARK] === secret;

/**
 * `POST /batch` answers several reads at once. Each one is a real request to this same server,
 * with the caller's token, so authentication and validation apply exactly as usual.
 */
export function createBatchRouter(): Router {
  const router = Router();
  router.post('/batch', async (req, res) => {
    const { paths } = parseBody(BatchRequestSchema, req);
    const authorization = req.get('authorization');
    if (!authorization) throw new UnauthenticatedError();
    res.locals['reads'] = paths;
    const { localAddress = '127.0.0.1', localPort = 0 } = req.socket;
    const host = localAddress.includes(':') ? `[${localAddress}]` : localAddress;
    const answers: BatchResponse = await Promise.all(
      paths.map(async (path) => {
        const answer = await fetch(`http://${host}:${String(localPort)}/api/v1${path}`, {
          // The answers are read right here, so compressing them would be wasted work.
          headers: { authorization, [MARK]: secret, 'accept-encoding': 'identity' },
        });
        return { status: answer.status, body: await answer.json() };
      }),
    );
    // An expired token fails the whole batch, so the client refreshes it and asks again.
    if (answers.some((a) => a.status === 401)) throw new UnauthenticatedError();
    res.json(answers);
  });
  return router;
}
