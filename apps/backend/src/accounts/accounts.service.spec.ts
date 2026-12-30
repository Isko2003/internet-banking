import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { isValidIban } from '../common/iban';
import { PrismaService } from '../prisma/prisma.service';
import { AccountsService, MAX_OPEN_ACCOUNTS } from './accounts.service';
import { CreateAccountDto } from './dto/create-account.dto';

type CreateArgs = { data: { iban: string; name: string; currency: string } };

describe('AccountsService.create', () => {
  const tx = {
    $queryRaw: jest.fn(),
    account: {
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn((run: (db: typeof tx) => unknown) => run(tx)),
  };
  const service = new AccountsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    tx.account.findUnique.mockResolvedValue(null);
    tx.account.create.mockImplementation(({ data }: CreateArgs) =>
      Promise.resolve({ id: 1, ...data }),
    );
  });

  it('locks the user and creates an empty account with a valid IBAN', async () => {
    tx.account.count.mockResolvedValue(0);

    const account = await service.create(7, {
      name: 'Savings',
      currency: 'EUR',
    });

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(account).toMatchObject({ userId: 7, currency: 'EUR', balance: 0 });
    expect(isValidIban(account.iban)).toBe(true);
  });

  it('rejects an account above the limit', async () => {
    tx.account.count.mockResolvedValue(MAX_OPEN_ACCOUNTS);

    await expect(
      service.create(7, { name: 'One more', currency: 'AZN' }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.account.create).not.toHaveBeenCalled();
  });
});

describe('CreateAccountDto', () => {
  async function invalidFields(body: object): Promise<string[]> {
    const errors = await validate(plainToInstance(CreateAccountDto, body));
    return errors.map((error) => error.property);
  }

  it('accepts a normal request', async () => {
    expect(await invalidFields({ name: 'Savings', currency: 'AZN' })).toEqual(
      [],
    );
  });

  it('rejects a blank or too long name and an unknown currency', async () => {
    expect(await invalidFields({ name: '   ', currency: 'GBP' })).toEqual([
      'name',
      'currency',
    ]);
    expect(
      await invalidFields({ name: 'a'.repeat(41), currency: 'AZN' }),
    ).toEqual(['name']);
  });
});
