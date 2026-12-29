import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { OtpService } from '../otp/otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserTransferDto } from './dto/create-user-transfer.dto';
import { UserTransfersService } from './user-transfers.service';

type LedgerEntry = {
  category: string;
  amount: Prisma.Decimal;
  operationId: string;
};

describe('UserTransfersService', () => {
  const tx = {
    account: { updateMany: jest.fn() },
    userTransfer: { create: jest.fn() },
    transaction: { create: jest.fn() },
  };
  const prisma = {
    account: { findUnique: jest.fn() },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };

  const dto: CreateUserTransferDto = {
    debitAccountId: 1,
    recipientType: 'card',
    recipientIdentifier: '4111111111111111',
    recipientName: 'Test Recipient',
    amount: 100,
    otpSessionId: 'session-id',
  };

  let service: UserTransfersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.account.findUnique.mockResolvedValue({
      id: 1,
      userId: 10,
      balance: 1000,
      currency: 'AZN',
      status: 'active',
    });
    tx.account.updateMany.mockResolvedValue({ count: 1 });
    tx.userTransfer.create.mockResolvedValue({ id: 1, amount: 100, fee: 2 });
    tx.transaction.create.mockResolvedValue({ id: 501 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserTransfersService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: NotificationsService,
          useValue: { createForUser: jest.fn() },
        },
        {
          provide: OtpService,
          useValue: { consumeVerifiedSession: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(UserTransfersService);
  });

  const ledgerEntries = () =>
    (tx.transaction.create.mock.calls as [{ data: LedgerEntry }][]).map(
      ([arg]) => arg.data,
    );

  it('records the principal and the fee as separate ledger entries', async () => {
    await service.create(10, dto);

    expect(tx.account.updateMany).toHaveBeenCalledWith({
      where: { id: 1, balance: { gte: new Prisma.Decimal(102) } },
      data: { balance: { decrement: new Prisma.Decimal(102) } },
    });

    const entries = ledgerEntries();
    expect(entries.map((e) => [e.category, Number(e.amount)])).toEqual([
      ['transfer', 100],
      ['fee', 2],
    ]);

    const [[transferArg]] = tx.userTransfer.create.mock.calls as [
      [{ data: { operationId: string } }],
    ];
    expect(transferArg.data.operationId).toEqual(expect.any(String));
    for (const entry of entries) {
      expect(entry.operationId).toBe(transferArg.data.operationId);
    }
  });

  it('writes no records when the balance update matches no rows', async () => {
    tx.account.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.create(10, dto)).rejects.toThrow(BadRequestException);

    expect(tx.userTransfer.create).not.toHaveBeenCalled();
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });
});
