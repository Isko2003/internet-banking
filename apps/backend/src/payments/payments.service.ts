import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CheckDebtDto } from './dto/check-debt.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { CardsService } from '../cards/cards.service';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const PAYMENT_CURRENCY = 'AZN';

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private cardsService: CardsService,
  ) {}

  private serialize<T extends { amount: Prisma.Decimal | number }>(payment: T) {
    return {
      ...payment,
      amount: Number(payment.amount),
    };
  }

  async findAllForUser(userId: number) {
    const userAccounts = await this.prisma.account.findMany({
      where: { userId },
      select: { id: true },
    });
    const accountIds = userAccounts.map((a) => a.id);

    const payments = await this.prisma.payment.findMany({
      where: { debitAccountId: { in: accountIds } },
      orderBy: { date: 'desc' },
    });

    return payments.map((p) => this.serialize(p));
  }

  async checkDebt(dto: CheckDebtDto) {
    const provider = await this.prisma.paymentProvider.findUnique({
      where: { id: dto.providerId },
    });

    if (!provider) {
      throw new NotFoundException('Provayder tapılmadı');
    }

    const amount = Math.round((Math.random() * 90 + 10) * 100) / 100;

    return {
      amount,
      description: `${provider.name} üzrə borc`,
    };
  }

  async pay(userId: number, dto: CreatePaymentDto) {
    const debitAccount = await this.prisma.account.findUnique({
      where: { id: dto.debitAccountId },
    });

    if (!debitAccount) {
      throw new NotFoundException('Hesab tapılmadı');
    }
    if (debitAccount.userId !== userId) {
      throw new ForbiddenException('Bu hesaba giriş icazəniz yoxdur');
    }
    if (debitAccount.status !== 'active') {
      throw new BadRequestException('Hesab aktiv deyil');
    }

    // Borc məbləğləri AZN-dir; başqa valyutadan eyni rəqəmi çıxmaq olmaz
    if (debitAccount.currency !== PAYMENT_CURRENCY) {
      throw new BadRequestException(
        `Ödəniş yalnız ${PAYMENT_CURRENCY} hesabından mümkündür`,
      );
    }

    const provider = await this.prisma.paymentProvider.findUnique({
      where: { id: dto.providerId },
    });
    if (!provider) {
      throw new NotFoundException('Provayder tapılmadı');
    }

    const amount = new Prisma.Decimal(dto.amount);
    if (new Prisma.Decimal(debitAccount.balance).lt(amount)) {
      throw new BadRequestException('Balans kifayət etmir');
    }

    const operationId = randomUUID();
    const result = await this.prisma.$transaction(async (tx) => {
      const debitUpdate = await tx.account.updateMany({
        where: { id: debitAccount.id, balance: { gte: amount } },
        data: { balance: { decrement: amount } },
      });

      if (debitUpdate.count === 0) {
        throw new BadRequestException('Balans kifayət etmir');
      }

      // Yuxarıdakı UPDATE hesab sətrini commit-ə qədər kilidləyir, ona görə
      // eyni hesabdan paralel ödənişlər limiti növbə ilə yoxlayır.
      // Limit aşılsa, xəta bütün transaction-ı (balans daxil) geri qaytarır.
      if (dto.cardId) {
        await this.cardsService.assertWithinDailyLimit(
          tx,
          userId,
          dto.cardId,
          debitAccount.id,
          amount,
        );
      }

      const payment = await tx.payment.create({
        data: {
          debitAccountId: debitAccount.id,
          providerId: provider.id,
          category: provider.category,
          providerName: provider.name,
          fields: dto.fields,
          amount,
          description: dto.description || `${provider.name} ödənişi`,
          status: 'completed',
          operationId,
        },
      });

      const transaction = await tx.transaction.create({
        data: {
          accountId: debitAccount.id,
          cardId: dto.cardId,
          type: 'expense',
          amount,
          currency: debitAccount.currency,
          category: provider.category,
          description: dto.description || `${provider.name} ödənişi`,
          status: 'completed',
          operationId,
        },
      });

      return { ...payment, transactionId: transaction.id };
    });

    await this.notificationsService.createForUser(
      userId,
      `${provider.name} üzrə ${dto.amount} ${debitAccount.currency} ödəniş edildi`,
      'transaction',
    );

    return this.serialize(result);
  }
}
