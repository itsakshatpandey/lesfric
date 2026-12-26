import type { Router } from 'express';
import type { Config } from '../../config/env.js';
import type { Connection } from '../../shared/db/mongo.js';
import type { IdGenerator } from '../../shared/ids/id-generator.js';
import type { Logger } from '../../shared/logger.js';
import type { Clock } from '../../shared/time/clock.js';
import { AuthController } from './controllers/auth.controller.js';
import { createAuthenticate } from './http/authenticate.js';
import { createAuthRateLimiters } from './http/rate-limiters.js';
import type { IdentityApi } from './identity.api.js';
import { createSessionModel } from './models/session.model.js';
import { createUserModel } from './models/user.model.js';
import { MongoSessionRepository } from './repositories/mongo/mongo-session.repository.js';
import { MongoUserRepository } from './repositories/mongo/mongo-user.repository.js';
import { createIdentityRouter } from './routes.js';
import { AuthService } from './services/auth.service.js';
import { Argon2PasswordHasher } from './services/password-hasher.js';
import { SessionService } from './services/session.service.js';
import { TokenService } from './services/token.service.js';

export type { IdentityApi };

interface Deps {
  conn: Connection;
  ids: IdGenerator;
  clock: Clock;
  config: Config;
  logger: Logger;
}

export async function createIdentityModule({ conn, ids, clock, config, logger }: Deps): Promise<{
  router: Router;
  api: IdentityApi;
}> {
  const userModel = createUserModel(conn);
  const sessionModel = createSessionModel(conn);
  await Promise.all([userModel.createIndexes(), sessionModel.createIndexes()]);

  const tokens = new TokenService(config, clock);
  const sessions = new SessionService(
    new MongoSessionRepository(sessionModel),
    ids,
    clock,
    config,
    logger,
  );
  const auth = new AuthService(
    new MongoUserRepository(userModel),
    sessions,
    tokens,
    new Argon2PasswordHasher(),
    ids,
  );
  const authenticate = createAuthenticate(tokens);
  return {
    router: createIdentityRouter(
      new AuthController(auth),
      createAuthRateLimiters(),
      authenticate,
      config.REGISTRATION_ENABLED,
    ),
    api: { authenticate },
  };
}
