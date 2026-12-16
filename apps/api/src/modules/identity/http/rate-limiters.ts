import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

export interface AuthRateLimiters {
  register: RequestHandler;
  login: RequestHandler;
  refresh: RequestHandler;
}

const MINUTE = 60_000;

function limiter(limit: number, windowMs: number): RequestHandler {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later' } },
  });
}

/** Per IP, in memory. */
export function createAuthRateLimiters(): AuthRateLimiters {
  return {
    register: limiter(5, 60 * MINUTE),
    login: limiter(10, 15 * MINUTE),
    refresh: limiter(60, 15 * MINUTE),
  };
}
