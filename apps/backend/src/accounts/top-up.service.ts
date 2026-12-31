import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { startOfBankDay } from '../common/bank-time';
import { PrismaService } from '../prisma/prisma.service';

export const DAILY_TOP_UP_LIMIT = 3000;

// Simulation only: this creates money, so it stays off unless explicitly enabled
@Injectable()
export class TopUpService {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  async topUp(userId: number, accountId: number, value: number) {
    if (this.config.get<string>('DEMO_TOP_UP') !== 'enabled') {
      throw new ForbiddenException('Demo balans artırma aktiv deyil');
    }
    const amount = new Prisma.Decimal(value);

    return this.prisma.$transaction(async (tx) => {
      // Parallel top-ups of one user wait here, so they cannot pass the limit
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;

      const account = await tx.account.findUnique({ where: { id: accountId } });
      if (!account || account.userId !== userId) {
        throw new ForbiddenException('Bu hesaba giriş icazəniz yoxdur');
      }
      if (account.status !== 'active') {
        throw new BadRequestException('Hesab aktiv deyil');
      }

      const today = await tx.transaction.aggregate({
        where: {
          account: { userId },
          category: 'top_up',
          currency: account.currency,
          date: { gte: startOfBankDay() },
        },
        _sum: { amount: true },
      });
      const usedToday = new Prisma.Decimal(today._sum.amount ?? 0);
      if (usedToday.plus(amount).gt(DAILY_TOP_UP_LIMIT)) {
        const remaining = Prisma.Decimal.max(
          new Prisma.Decimal(DAILY_TOP_UP_LIMIT).minus(usedToday),
          0,
        );
        throw new BadRequestException(
          `Gündəlik demo limit aşılıb. Qalıq: ${remaining.toFixed(2)} ${account.currency}`,
        );
      }

      const updated = await tx.account.update({
        where: { id: account.id },
        data: { balance: { increment: amount } },
      });

      await tx.transaction.create({
        data: {
          accountId: account.id,
          type: 'income',
          amount,
          currency: account.currency,
          category: 'top_up',
          description: 'Demo balans artırma',
          status: 'completed',
          operationId: randomUUID(),
        },
      });

      return {
        ...updated,
        balance: Number(updated.balance),
        blockedAmount: Number(updated.blockedAmount),
      };
    });
  }
}
