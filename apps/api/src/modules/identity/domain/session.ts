export interface Session {
  id: string;
  userId: string;
  refreshTokenHash: string;
  previousRefreshTokenHash: string | null;
  expiresAt: Date;
  lastUsedAt: Date;
  userAgent: string | null;
  createdAt: Date;
}

export type NewSession = Omit<Session, 'createdAt' | 'previousRefreshTokenHash'>;
