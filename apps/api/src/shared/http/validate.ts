import type { Request } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/app-error.js';

function parse<S extends z.ZodType>(schema: S, value: unknown, where: string): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(`Invalid request ${where}`, { issues: result.error.issues });
  }
  return result.data;
}

export const parseBody = <S extends z.ZodType>(schema: S, req: Request) =>
  parse(schema, req.body ?? {}, 'body');
export const parseQuery = <S extends z.ZodType>(schema: S, req: Request) =>
  parse(schema, req.query, 'query');
export const parseParams = <S extends z.ZodType>(schema: S, req: Request) =>
  parse(schema, req.params, 'parameters');
