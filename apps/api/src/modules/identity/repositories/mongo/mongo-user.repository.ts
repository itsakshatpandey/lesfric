import { isDuplicateKeyError, toDomain } from '../../../../shared/db/schema-helpers.js';
import { ConflictError } from '../../../../shared/errors/app-error.js';
import type { NewUser, User, UserWithSecret } from '../../domain/user.js';
import type { UserDoc, UserModel } from '../../models/user.model.js';
import type { UserRepository } from '../user.repository.js';

function toUser(doc: UserDoc): User {
  return {
    id: doc._id,
    email: doc.email,
    displayName: doc.displayName,
    timezone: doc.timezone,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoUserRepository implements UserRepository {
  constructor(private readonly model: UserModel) {}

  async findById(id: string): Promise<User | null> {
    const doc = await this.model.findById(id).lean<UserDoc>();
    return doc ? toUser(doc) : null;
  }

  async findByEmailWithSecret(email: string): Promise<UserWithSecret | null> {
    const doc = await this.model.findOne({ email }).lean<UserDoc>();
    return doc ? toDomain(doc) : null;
  }

  async findByIdWithSecret(id: string): Promise<UserWithSecret | null> {
    const doc = await this.model.findById(id).lean<UserDoc>();
    return doc ? toDomain(doc) : null;
  }

  async create(user: NewUser): Promise<User> {
    const { id, ...fields } = user;
    try {
      const doc = await this.model.create({ _id: id, ...fields });
      return toUser(doc.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictError('EMAIL_TAKEN', 'An account with this email already exists');
      }
      throw err;
    }
  }

  async update(
    id: string,
    patch: { displayName?: string; timezone?: string },
  ): Promise<User | null> {
    const doc = await this.model
      .findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' })
      .lean<UserDoc>();
    return doc ? toUser(doc) : null;
  }

  async updatePasswordHash(id: string, hash: string): Promise<void> {
    await this.model.updateOne({ _id: id }, { $set: { passwordHash: hash } });
  }
}
