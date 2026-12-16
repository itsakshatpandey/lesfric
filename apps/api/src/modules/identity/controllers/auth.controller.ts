import {
  ChangePasswordRequestSchema,
  LoginRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  SessionIdParamsSchema,
  UpdateMeRequestSchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../shared/http/request-context.js';
import { parseBody, parseParams } from '../../../shared/http/validate.js';
import type { AuthService } from '../services/auth.service.js';
import { toSessionResponse, toTokenResponse, toUserResponse } from './presenters.js';

const userAgentOf = (req: Request) => req.get('user-agent')?.slice(0, 300) ?? null;

export class AuthController {
  constructor(private readonly auth: AuthService) {}

  register = async (req: Request, res: Response) => {
    const result = await this.auth.register(
      parseBody(RegisterRequestSchema, req),
      userAgentOf(req),
    );
    res.status(201).location('/api/v1/users/me').json(toTokenResponse(result));
  };

  login = async (req: Request, res: Response) => {
    const result = await this.auth.login(parseBody(LoginRequestSchema, req), userAgentOf(req));
    res.status(201).json(toTokenResponse(result));
  };

  refresh = async (req: Request, res: Response) => {
    const { refreshToken } = parseBody(RefreshRequestSchema, req);
    res.json(toTokenResponse(await this.auth.refresh(refreshToken)));
  };

  listSessions = async (req: Request, res: Response) => {
    const ctx = requireCtx(req);
    const sessions = await this.auth.listSessions(ctx);
    res.json(sessions.map((s) => toSessionResponse(s, ctx.sessionId)));
  };

  logout = async (req: Request, res: Response) => {
    await this.auth.logout(requireCtx(req));
    res.status(204).end();
  };

  revokeSession = async (req: Request, res: Response) => {
    const ctx = requireCtx(req);
    await this.auth.revokeSession(ctx, parseParams(SessionIdParamsSchema, req).id);
    res.status(204).end();
  };

  me = async (req: Request, res: Response) => {
    res.json(toUserResponse(await this.auth.getMe(requireCtx(req))));
  };

  updateMe = async (req: Request, res: Response) => {
    const ctx = requireCtx(req);
    res.json(toUserResponse(await this.auth.updateMe(ctx, parseBody(UpdateMeRequestSchema, req))));
  };

  changePassword = async (req: Request, res: Response) => {
    const ctx = requireCtx(req);
    await this.auth.changePassword(ctx, parseBody(ChangePasswordRequestSchema, req));
    res.status(204).end();
  };
}
