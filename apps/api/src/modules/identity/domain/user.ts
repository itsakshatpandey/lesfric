export interface User {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Only used inside the identity module. */
export type UserWithSecret = User & { passwordHash: string };

export type NewUser = Pick<User, 'id' | 'email' | 'displayName' | 'timezone'> & {
  passwordHash: string;
};
