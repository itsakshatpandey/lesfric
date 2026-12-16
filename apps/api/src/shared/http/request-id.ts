import type { RequestHandler } from 'express';
import type { IdGenerator } from '../ids/id-generator.js';

const SAFE = /^[\w.-]{1,128}$/;

export function createRequestId(ids: IdGenerator): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    const id = incoming && SAFE.test(incoming) ? incoming : ids.next();
    req.id = id;
    res.setHeader('X-Request-Id', id);
    next();
  };
}
