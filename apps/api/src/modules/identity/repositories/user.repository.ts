import type { NewUser, User, UserWithSecret } from '../domain/user.js';

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmailWithSecret(email: string): Promise<UserWithSecret | null>;
  findByIdWithSecret(id: string): Promise<UserWithSecret | null>;
  /** Throws `ConflictError('EMAIL_TAKEN')` if the email is already registered. */
  create(user: NewUser): Promise<User>;
  update(id: string, patch: { displayName?: string; timezone?: string }): Promise<User | null>;
  updatePasswordHash(id: string, hash: string): Promise<void>;
}
