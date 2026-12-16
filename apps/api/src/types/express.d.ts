import type { RequestContext } from '../shared/http/request-context.js';

declare global {
  namespace Express {
    interface Request {
      ctx?: RequestContext;
    }
  }
}

export {};
