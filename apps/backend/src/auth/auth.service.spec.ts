import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AccountsService } from '../accounts/accounts.service';
import { OtpService } from '../otp/otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, MAX_LOGIN_ATTEMPTS } from './auth.service';

const EMAIL = 'user@example.com';
const PASSWORD = 'Passw0rd1';

interface FakeUser {
  id: number;
  email: string;
  password: string;
  failedLoginCount: number;
  lockedUntil: Date | null;
}

interface FakeToken {
  id: number;
  userId: number;
  tokenHash: string;
  familyId: string | null;
  revoked: boolean;
  expiresAt: Date;
}

interface UserData {
  failedLoginCount?: number | { increment: number };
  lockedUntil?: Date | null;
}

// Minimal in-memory stand-in for the Prisma calls used by AuthService.
function createFakePrisma(user: FakeUser) {
  const tokens: FakeToken[] = [];

  const applyUserData = (data: UserData) => {
    const count = data.failedLoginCount;
    if (typeof count === 'number') user.failedLoginCount = count;
    else if (count) user.failedLoginCount += count.increment;
    if (data.lockedUntil !== undefined) user.lockedUntil = data.lockedUntil;
  };

  const prisma = {
    user: {
      findUnique: () => Promise.resolve({ ...user, settings: null }),
      update: ({ data }: { data: UserData }) => {
        applyUserData(data);
        return Promise.resolve({ ...user });
      },
      updateMany: ({ data }: { data: UserData }) => {
        const expired = !!user.lockedUntil && user.lockedUntil <= new Date();
        if (expired) applyUserData(data);
        return Promise.resolve({ count: expired ? 1 : 0 });
      },
    },
    refreshToken: {
      create: ({ data }: { data: Omit<FakeToken, 'id' | 'revoked'> }) => {
        tokens.push({ ...data, id: tokens.length + 1, revoked: false });
        return Promise.resolve();
      },
      findUnique: ({ where }: { where: Partial<FakeToken> }) => {
        const token = tokens.find((t) => matches(t, where));
        return Promise.resolve(token ? { ...token, user: { ...user } } : null);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: Partial<FakeToken>;
        data: Partial<FakeToken>;
      }) => {
        const found = tokens.filter((t) => matches(t, where));
        found.forEach((t) => Object.assign(t, data));
        return Promise.resolve({ count: found.length });
      },
    },
    $transaction: <T>(run: (tx: unknown) => Promise<T>) => run(prisma),
  };

  return { prisma, tokens };
}

function matches(token: FakeToken, where: Partial<FakeToken>): boolean {
  return Object.entries(where).every(
    ([key, value]) => token[key as keyof FakeToken] === value,
  );
}

describe('AuthService', () => {
  let user: FakeUser;
  let tokens: FakeToken[];
  let service: AuthService;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test-access-secret';
    process.env.JWT_EXPIRES_IN = '15m';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
  });

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    user = {
      id: 1,
      email: EMAIL,
      password: await bcrypt.hash(PASSWORD, 4),
      failedLoginCount: 0,
      lockedUntil: null,
    };

    const fake = createFakePrisma(user);
    tokens = fake.tokens;
    service = new AuthService(
      fake.prisma as unknown as PrismaService,
      new JwtService({}),
      {} as AccountsService,
      {} as OtpService,
    );
  });

  async function login(password = PASSWORD) {
    const result = await service.login({ email: EMAIL, password });
    if (!('refreshToken' in result)) throw new Error('Unexpected 2FA');
    return result;
  }

  describe('login lockout', () => {
    async function failTimes(times: number) {
      for (let i = 0; i < times; i++) {
        await expect(login('wrong-pass1')).rejects.toThrow(
          UnauthorizedException,
        );
      }
    }

    it('locks the account after too many failures', async () => {
      await failTimes(MAX_LOGIN_ATTEMPTS);

      expect(user.lockedUntil).not.toBeNull();
      await expect(login()).rejects.toThrow(UnauthorizedException);
    });

    it('allows login again after the lock expires', async () => {
      await failTimes(MAX_LOGIN_ATTEMPTS);
      user.lockedUntil = new Date(Date.now() - 1000);

      await expect(login()).resolves.toHaveProperty('accessToken');
      expect(user.failedLoginCount).toBe(0);
      expect(user.lockedUntil).toBeNull();
    });

    it('resets the counter after a successful login', async () => {
      await failTimes(MAX_LOGIN_ATTEMPTS - 1);
      await login();

      expect(user.failedLoginCount).toBe(0);
    });

    it('rejects guesses beyond the limit even when sent in parallel', async () => {
      const guesses = Array.from({ length: MAX_LOGIN_ATTEMPTS }, () =>
        login('wrong-pass1'),
      );
      guesses.push(login(PASSWORD));

      const results = await Promise.allSettled(guesses);

      expect(results.every((r) => r.status === 'rejected')).toBe(true);
    });

    it('does not return lockout fields or the password', async () => {
      const { user: safeUser } = await login();

      expect(safeUser).not.toHaveProperty('password');
      expect(safeUser).not.toHaveProperty('failedLoginCount');
      expect(safeUser).not.toHaveProperty('lockedUntil');
    });
  });

  describe('refresh tokens', () => {
    it('issues different tokens for logins within the same second', async () => {
      const first = await login();
      const second = await login();

      expect(first.refreshToken).not.toBe(second.refreshToken);
    });

    it('rotates the token and keeps the family', async () => {
      const first = await login();
      const second = await service.refresh(first.refreshToken);

      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(tokens[0].revoked).toBe(true);
      expect(tokens[1].familyId).toBe(tokens[0].familyId);
    });

    it('revokes the whole family when a used token is replayed', async () => {
      const first = await login();
      const second = await service.refresh(first.refreshToken);

      await expect(service.refresh(first.refreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.refresh(second.refreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('lets only one of two parallel refreshes succeed', async () => {
      const { refreshToken } = await login();

      const results = await Promise.allSettled([
        service.refresh(refreshToken),
        service.refresh(refreshToken),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('revokes the session on logout without touching other logins', async () => {
      const phone = await login();
      const laptop = await login();

      await service.logout(phone.refreshToken);

      await expect(service.refresh(phone.refreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(
        service.refresh(laptop.refreshToken),
      ).resolves.toHaveProperty('accessToken');
    });
  });
});
