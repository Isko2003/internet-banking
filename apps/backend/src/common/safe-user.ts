import { User } from '@prisma/client';

export type SafeUser = Omit<
  User,
  'password' | 'failedLoginCount' | 'lockedUntil'
>;

export function toSafeUser(user: User): SafeUser {
  const safeUser: Partial<User> = { ...user };
  delete safeUser.password;
  delete safeUser.failedLoginCount;
  delete safeUser.lockedUntil;
  return safeUser as SafeUser;
}
