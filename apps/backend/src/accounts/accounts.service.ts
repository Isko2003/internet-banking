import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { Account } from '@prisma/client';

const IBAN_GENERATION_MAX_ATTEMPTS = 5;

function generateIban(): string {
    const checkDigits = randomInt(10, 99);
  let accountDigits = '';
  for (let i = 0; i < 16; i++) {
    accountDigits += randomInt(0, 10).toString();
  }
  return `AZ${checkDigits}NABZ${accountDigits}`;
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
    for (let attempt = 1; attempt <= IBAN_GENERATION_MAX_ATTEMPTS; attempt++) {
      const iban = generateIban();
      const existing = await this.prisma.account.findUnique({
        where: { iban },
        select: { id: true },
      });
      if (existing) continue;

      const account = await this.prisma.account.create({
        data: {
          userId,
          name: dto.name,
          currency: dto.currency,
          iban,
          balance: 0,
          blockedAmount: 0,
        },
      });

      return this.serialize(account);
    }

    throw new InternalServerErrorException(
      'Hesab üçün unikal IBAN generasiya edilə bilmədi, yenidən cəhd edin',
    );
  }
}
