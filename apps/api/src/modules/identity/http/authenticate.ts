import type { RequestHandler } from 'express';
import { UnauthenticatedError } from '../../../shared/errors/app-error.js';
import type { TokenService } from '../services/token.service.js';

export function createAuthenticate(tokens: TokenService): RequestHandler {
  return async (req, res, next) => {
    try {
      const [scheme, token, ...rest] = req.get('authorization')?.split(' ') ?? [];
      if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
        throw new UnauthenticatedError();
      }
      const payload = await tokens.verifyAccessToken(token);
      req.ctx = { ...payload, requestId: typeof req.id === 'string' ? req.id : '' };
    } catch (err) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      throw err;
    }
    next();
  };
}
