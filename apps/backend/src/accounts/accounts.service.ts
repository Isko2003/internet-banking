import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { Account, Prisma } from '@prisma/client';
import { buildIban } from '../common/iban';

const IBAN_GENERATION_MAX_ATTEMPTS = 5;
export const MAX_OPEN_ACCOUNTS = 5;

function generateIban(): string {
  let accountNumber = '';
  for (let i = 0; i < 16; i++) {
    accountNumber += randomInt(0, 10).toString();
  }
  return buildIban(accountNumber);
}

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService) {}

  private serialize(account: Account) {
    return {
      ...account,
      balance: Number(account.balance),
      blockedAmount: Number(account.blockedAmount),
    };
  }

  async findAllForUser(userId: number) {
    const accounts = await this.prisma.account.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return accounts.map((a) => this.serialize(a));
  }

  async findOne(userId: number, id: number) {
    const account = await this.prisma.account.findUnique({ where: { id } });

    if (!account) {
      throw new NotFoundException('Hesab tapılmadı');
    }

    if (account.userId !== userId) {
      throw new ForbiddenException('Bu hesaba giriş icazəniz yoxdur');
    }

    return this.serialize(account);
  }

  async create(userId: number, dto: CreateAccountDto) {
    return this.prisma.$transaction(async (tx) => {
      // Parallel requests of one user wait here, so they cannot bypass the limit.
      // NO KEY UPDATE does not block inserts that only reference the user.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;

      const openAccounts = await tx.account.count({
        where: { userId, status: { not: 'closed' } },
      });
      if (openAccounts >= MAX_OPEN_ACCOUNTS) {
        throw new BadRequestException(
          `Ən çox ${MAX_OPEN_ACCOUNTS} açıq hesabınız ola bilər`,
        );
      }

      const account = await tx.account.create({
        data: {
          userId,
          name: dto.name,
          currency: dto.currency,
          iban: await this.findFreeIban(tx),
          balance: 0,
          blockedAmount: 0,
        },
      });

      return this.serialize(account);
    });
  }

  private async findFreeIban(db: Prisma.TransactionClient): Promise<string> {
    for (let attempt = 1; attempt <= IBAN_GENERATION_MAX_ATTEMPTS; attempt++) {
      const iban = generateIban();
      const existing = await db.account.findUnique({
        where: { iban },
        select: { id: true },
      });
      if (!existing) return iban;
    }

    throw new InternalServerErrorException(
      'Hesab üçün unikal IBAN generasiya edilə bilmədi, yenidən cəhd edin',
    );
  }
}
