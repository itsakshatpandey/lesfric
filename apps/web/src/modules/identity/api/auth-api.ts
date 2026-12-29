import type {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  TokenResponse,
  UpdateMeRequest,
  UserResponse,
} from '@lesfric/contracts';
import type { AccessTokens } from '../../../shared/http/client';

export type User = UserResponse;

export interface AuthApi {
  readonly tokens: AccessTokens;
  /** Who was signed in last on this device, known without asking the server. */
  remembered(): User | null;
  /** Restores the signed-in user from a stored refresh token, or returns null. */
  restore(): Promise<User | null>;
  login(input: LoginRequest): Promise<User>;
  register(input: RegisterRequest): Promise<User>;
  logout(): Promise<void>;
  updateMe(patch: UpdateMeRequest): Promise<User>;
  /** Keeps this session and ends the user's other ones. */
  changePassword(input: ChangePasswordRequest): Promise<void>;
  /** Called when the session ends for any reason, including in another tab. */
  onSignedOut(listener: () => void): () => void;
}

export type { TokenResponse };
