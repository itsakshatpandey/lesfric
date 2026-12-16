export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', details?: unknown) {
    super(400, 'VALIDATION', message, details);
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id?: string) {
    super(404, 'NOT_FOUND', `${entity} not found`, id ? { id } : undefined);
  }
}

export class ConflictError extends AppError {
  constructor(reason: string, message: string, details?: Record<string, unknown>) {
    super(409, 'CONFLICT', message, { ...details, reason });
  }
}

export class DeadlineConflictError extends AppError {
  constructor(conflicts: readonly unknown[]) {
    super(409, 'DEADLINE_CONFLICT', 'Deadline would be later than the parent deadline', {
      conflicts,
    });
  }
}
