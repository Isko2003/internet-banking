import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CardsService, MAX_CARDS } from './cards.service';

type CreateArgs = { data: Record<string, unknown> };

describe('CardsService', () => {
  const tx = {
    $queryRaw: jest.fn(),
    account: { findUnique: jest.fn() },
    user: { findUniqueOrThrow: jest.fn() },
    card: { count: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((run: (db: typeof tx) => unknown) => run(tx)),
    card: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  };
  const service = new CardsService(prisma as unknown as PrismaService);
  const order = {
    accountId: 3,
    type: 'debit',
    paymentSystem: 'Mastercard',
  } as const;

  const account = { name: 'Main', balance: 250, currency: 'EUR' };

  beforeEach(() => {
    jest.clearAllMocks();
    tx.account.findUnique.mockResolvedValue({ userId: 7, status: 'active' });
    tx.user.findUniqueOrThrow.mockResolvedValue({
      firstName: 'Ali',
      lastName: 'Aliyev',
    });
    tx.card.count.mockResolvedValue(0);
    tx.card.findUnique.mockResolvedValue(null);
    tx.card.create.mockImplementation(({ data }: CreateArgs) =>
      Promise.resolve({ id: 1, balance: 0, account, ...data }),
    );
  });

  it('takes the holder name from the profile and masks the number', async () => {
    const card = await service.create(7, order);

    expect(card.holderName).toBe('ALİ ALİYEV');
    expect(card.number).toMatch(/^5103 \d{2}\*\* \*\*\*\* \d{4}$/);
  });

  it('retries when the number is already taken', async () => {
    tx.card.findUnique.mockResolvedValueOnce({ id: 9 });

    await service.create(7, order);

    expect(tx.card.findUnique).toHaveBeenCalledTimes(2);
  });

  it('rejects a foreign or blocked account and the card limit', async () => {
    await expect(service.create(8, order)).rejects.toThrow(ForbiddenException);

    tx.account.findUnique.mockResolvedValueOnce({
      userId: 7,
      status: 'blocked',
    });
    await expect(service.create(7, order)).rejects.toThrow(BadRequestException);

    tx.card.count.mockResolvedValueOnce(MAX_CARDS);
    await expect(service.create(7, order)).rejects.toThrow(BadRequestException);

    expect(tx.card.create).not.toHaveBeenCalled();
  });

  it('shows the balance and currency of the linked account', async () => {
    prisma.card.findMany.mockResolvedValue([
      { id: 1, balance: 0, dailyLimit: 800, account },
    ]);

    const [card] = await service.findAllForUser(7);

    expect(card).toMatchObject({
      accountName: 'Main',
      balance: 250,
      currency: 'EUR',
    });
    expect(card).not.toHaveProperty('account');
  });

  it('does not reactivate an expired card', async () => {
    prisma.card.findUnique.mockResolvedValue({
      userId: 7,
      status: 'expired',
      account,
    });

    await expect(service.updateStatus(7, 1, 'active')).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.card.update).not.toHaveBeenCalled();
  });
});
