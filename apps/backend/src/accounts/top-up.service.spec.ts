import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { TopUpDto } from './dto/top-up.dto';
import { DAILY_TOP_UP_LIMIT, TopUpService } from './top-up.service';

describe('TopUpService', () => {
  const tx = {
    $queryRaw: jest.fn(),
    account: { findUnique: jest.fn(), update: jest.fn() },
    transaction: { aggregate: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((run: (db: typeof tx) => unknown) => run(tx)),
  };
  const config = { get: jest.fn() };
  const service = new TopUpService(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
  );
  const account = { id: 3, userId: 7, status: 'active', currency: 'AZN' };

  beforeEach(() => {
    jest.clearAllMocks();
    config.get.mockReturnValue('enabled');
    tx.account.findUnique.mockResolvedValue(account);
    tx.account.update.mockResolvedValue({
      ...account,
      balance: 100,
      blockedAmount: 0,
    });
    tx.transaction.aggregate.mockResolvedValue({ _sum: { amount: null } });
  });

  it('adds the money and records an income transaction', async () => {
    const result = await service.topUp(7, 3, 100);

    expect(result.balance).toBe(100);
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the feature is off', async () => {
    config.get.mockReturnValue(undefined);

    await expect(service.topUp(7, 3, 100)).rejects.toThrow(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a foreign account and the daily limit', async () => {
    await expect(service.topUp(8, 3, 100)).rejects.toThrow(ForbiddenException);

    tx.transaction.aggregate.mockResolvedValueOnce({
      _sum: { amount: DAILY_TOP_UP_LIMIT },
    });
    await expect(service.topUp(7, 3, 1)).rejects.toThrow(BadRequestException);

    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('validates the amount', async () => {
    for (const amount of [0, -5, 1.001, 1000.01]) {
      const errors = await validate(plainToInstance(TopUpDto, { amount }));
      expect(errors).not.toHaveLength(0);
    }
  });
});
