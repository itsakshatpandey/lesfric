import type {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateMeRequest,
} from '@lesfric/contracts';
import { NotFoundError, UnauthenticatedError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Session } from '../domain/session.js';
import type { User } from '../domain/user.js';
import type { UserRepository } from '../repositories/user.repository.js';
import type { PasswordHasher } from './password-hasher.js';
import type { SessionGrant, SessionService } from './session.service.js';
import type { TokenService } from './token.service.js';

export interface TokenResult {
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: User;
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly hasher: PasswordHasher,
    private readonly ids: IdGenerator,
  ) {}

  async register(input: RegisterRequest, userAgent: string | null): Promise<TokenResult> {
    const { password, ...fields } = input;
    const user = await this.users.create({
      id: this.ids.next(),
      ...fields,
      passwordHash: await this.hasher.hash(password),
    });
    return this.issue(user, await this.sessions.start(user.id, userAgent));
  }

  async login(input: LoginRequest, userAgent: string | null): Promise<TokenResult> {
    const found = await this.users.findByEmailWithSecret(input.email);
    if (!found) {
      await this.hasher.dummyVerify(input.password);
      throw badCredentials();
    }
    const { passwordHash, ...user } = found;
    if (!(await this.hasher.verify(passwordHash, input.password))) throw badCredentials();
    return this.issue(user, await this.sessions.start(user.id, userAgent));
  }

  async refresh(refreshToken: string): Promise<TokenResult> {
    const grant = await this.sessions.refresh(refreshToken);
    const user = await this.users.findById(grant.session.userId);
    if (!user) throw new UnauthenticatedError();
    return this.issue(user, grant);
  }

  logout(ctx: RequestContext): Promise<void> {
    return this.sessions.revoke(ctx.userId, ctx.sessionId);
  }

  revokeSession(ctx: RequestContext, id: string): Promise<void> {
    return this.sessions.revoke(ctx.userId, id);
  }

  listSessions(ctx: RequestContext): Promise<Session[]> {
    return this.sessions.list(ctx.userId);
  }

  async getMe(ctx: RequestContext): Promise<User> {
    const user = await this.users.findById(ctx.userId);
    if (!user) throw new NotFoundError('User');
    return user;
  }

  async updateMe(ctx: RequestContext, patch: UpdateMeRequest): Promise<User> {
    const user = await this.users.update(ctx.userId, {
      ...(patch.displayName !== undefined && { displayName: patch.displayName }),
      ...(patch.timezone !== undefined && { timezone: patch.timezone }),
    });
    if (!user) throw new NotFoundError('User');
    return user;
  }

  async changePassword(ctx: RequestContext, input: ChangePasswordRequest): Promise<void> {
    const found = await this.users.findByIdWithSecret(ctx.userId);
    if (!found || !(await this.hasher.verify(found.passwordHash, input.currentPassword))) {
      throw new UnauthenticatedError('Current password is incorrect');
    }
    await this.users.updatePasswordHash(ctx.userId, await this.hasher.hash(input.newPassword));
    await this.sessions.revokeOthers(ctx.userId, ctx.sessionId);
  }

  private async issue(user: User, grant: SessionGrant): Promise<TokenResult> {
    const access = await this.tokens.signAccessToken({
      userId: user.id,
      sessionId: grant.session.id,
      timezone: user.timezone,
    });
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: grant.refreshToken,
      refreshTokenExpiresAt: grant.session.expiresAt,
      user,
    };
  }
}

const badCredentials = () => new UnauthenticatedError('Invalid email or password');
