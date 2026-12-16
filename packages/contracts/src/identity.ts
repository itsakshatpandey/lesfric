import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';

export const EmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const PasswordSchema = z.string().min(10).max(128);

export const TimeZoneSchema = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { error: 'not a valid IANA timezone' },
);

const DisplayNameSchema = z.string().trim().min(1).max(80);

export const RegisterRequestSchema = z.strictObject({
  email: EmailSchema,
  password: PasswordSchema,
  displayName: DisplayNameSchema,
  timezone: TimeZoneSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** No password policy at login, only a size cap. */
export const LoginRequestSchema = z.strictObject({
  email: EmailSchema,
  password: z.string().min(1).max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshRequestSchema = z.strictObject({
  refreshToken: z.string().regex(/^[\w-]{43}$/),
});

export const UserResponseSchema = z.object({
  id: IdSchema,
  email: z.string(),
  displayName: z.string(),
  timezone: z.string(),
  createdAt: IsoDateTimeSchema,
});
export type UserResponse = z.infer<typeof UserResponseSchema>;

export const TokenResponseSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: IsoDateTimeSchema,
  refreshToken: z.string(),
  refreshTokenExpiresAt: IsoDateTimeSchema,
  user: UserResponseSchema,
});
export type TokenResponse = z.infer<typeof TokenResponseSchema>;

export const UpdateMeRequestSchema = z
  .strictObject({
    displayName: DisplayNameSchema.optional(),
    timezone: TimeZoneSchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;

export const ChangePasswordRequestSchema = z
  .strictObject({
    currentPassword: z.string().min(1).max(128),
    newPassword: PasswordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    error: 'new password must be different',
    path: ['newPassword'],
  });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const SessionResponseSchema = z.object({
  id: IdSchema,
  userAgent: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
  lastUsedAt: IsoDateTimeSchema,
  isCurrent: z.boolean(),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

export const SessionIdParamsSchema = z.object({ id: IdSchema });
