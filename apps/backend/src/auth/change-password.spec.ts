import { BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AccountsService } from '../accounts/accounts.service';
import { OtpService } from '../otp/otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

type UpdateArgs = { data: { password: string } };

describe('AuthService.changePassword', () => {
  const user = {
    id: 7,
    email: 'ali@example.com',
    password: bcrypt.hashSync('old-password', 4),
    failedLoginCount: 0,
    lockedUntil: null,
  };
  const tx = {
    user: { update: jest.fn() },
    refreshToken: { updateMany: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((run: (db: typeof tx) => unknown) => run(tx)),
  };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    { sign: () => 'token' } as unknown as JwtService,
    {} as AccountsService,
    {} as OtpService,
  );

  beforeAll(() => {
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.user.update.mockResolvedValue({ failedLoginCount: 1 });
    tx.user.update.mockImplementation(({ data }: UpdateArgs) =>
      Promise.resolve({ ...user, ...data }),
    );
  });

  it('stores a hash, revokes old sessions and returns a new one', async () => {
    const result = await service.changePassword(7, {
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });

    const [[{ data }]] = tx.user.update.mock.calls as [[UpdateArgs]];
    expect(await bcrypt.compare('new-password', data.password)).toBe(true);
    expect(tx.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 7, revoked: false },
      data: { revoked: true },
    });
    expect(tx.refreshToken.create).toHaveBeenCalledTimes(1);
    expect(result.user).not.toHaveProperty('password');
  });

  it('answers 400 to a wrong current password and changes nothing', async () => {
    await expect(
      service.changePassword(7, {
        currentPassword: 'wrong',
        newPassword: 'new-password',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects reusing the current password', async () => {
    await expect(
      service.changePassword(7, {
        currentPassword: 'old-password',
        newPassword: 'old-password',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
