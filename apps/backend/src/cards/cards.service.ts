import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PaymentSystem, Prisma } from '@prisma/client';
import { startOfBankDay } from '../common/bank-time';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCardDto } from './dto/create-card.dto';

const CARD_NUMBER_MAX_ATTEMPTS = 10;
export const MAX_CARDS = 5;

const CARD_PREFIXES: Record<PaymentSystem, string> = {
  Visa: '4169',
  Mastercard: '5103',
};

// A card has no money of its own: it shows the linked account
const WITH_ACCOUNT = {
  account: { select: { name: true, balance: true, currency: true } },
} satisfies Prisma.CardInclude;

type CardWithAccount = Prisma.CardGetPayload<{ include: typeof WITH_ACCOUNT }>;

function randomDigits(length: number): string {
  return randomInt(0, 10 ** length)
    .toString()
    .padStart(length, '0');
}

// Only a masked number is stored: the full one is never needed in this project
function generateCardNumber(paymentSystem: PaymentSystem): string {
  return `${CARD_PREFIXES[paymentSystem]} ${randomDigits(2)}** **** ${randomDigits(4)}`;
}

@Injectable()
export class CardsService {
  constructor(private prisma: PrismaService) {}

  private serialize({ account, ...card }: CardWithAccount) {
    return {
      ...card,
      accountName: account.name,
      currency: account.currency,
      balance: Number(account.balance),
      dailyLimit: Number(card.dailyLimit),
    };
  }

  async findAllForUser(userId: number) {
    const cards = await this.prisma.card.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: WITH_ACCOUNT,
    });
    return cards.map((c) => this.serialize(c));
  }

  async findOne(userId: number, id: number) {
    const card = await this.prisma.card.findUnique({
      where: { id },
      include: WITH_ACCOUNT,
    });
    if (!card) throw new NotFoundException('Kart tapılmadı');
    if (card.userId !== userId) throw new ForbiddenException('İcazə yoxdur');
    return this.serialize(card);
  }

  async create(userId: number, dto: CreateCardDto) {
    return this.prisma.$transaction(async (tx) => {
      // Same lock as account opening: parallel orders cannot bypass the limit
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;

      const account = await tx.account.findUnique({
        where: { id: dto.accountId },
      });
      if (!account || account.userId !== userId) {
        throw new ForbiddenException('Bu hesaba kart əlavə edə bilməzsiniz');
      }
      if (account.status !== 'active') {
        throw new BadRequestException('Hesab aktiv deyil');
      }

      const cardCount = await tx.card.count({
        where: { userId, status: { not: 'expired' } },
      });
      if (cardCount >= MAX_CARDS) {
        throw new BadRequestException(`Ən çox ${MAX_CARDS} kartınız ola bilər`);
      }

      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });

      const card = await tx.card.create({
        data: {
          userId,
          accountId: dto.accountId,
          number: await this.findFreeNumber(tx, dto.paymentSystem),
          type: dto.type,
          paymentSystem: dto.paymentSystem,
          expiry: this.generateExpiry(),
          holderName: `${user.firstName} ${user.lastName}`.toLocaleUpperCase(
            'az',
          ),
          dailyLimit: dto.type === 'credit' ? 1500 : 800,
        },
        include: WITH_ACCOUNT,
      });

      return this.serialize(card);
    });
  }

  async updateStatus(userId: number, id: number, status: 'active' | 'blocked') {
    const card = await this.findOne(userId, id);
    if (card.status === 'expired') {
      throw new BadRequestException('Vaxtı bitmiş kartın statusu dəyişmir');
    }

    const updated = await this.prisma.card.update({
      where: { id },
      data: { status },
      include: WITH_ACCOUNT,
    });
    return this.serialize(updated);
  }

  private async findFreeNumber(
    db: Prisma.TransactionClient,
    paymentSystem: PaymentSystem,
  ): Promise<string> {
    for (let attempt = 1; attempt <= CARD_NUMBER_MAX_ATTEMPTS; attempt++) {
      const number = generateCardNumber(paymentSystem);
      const existing = await db.card.findUnique({
        where: { number },
        select: { id: true },
      });
      if (!existing) return number;
    }

    throw new InternalServerErrorException(
      'Unikal kart nömrəsi yaradıla bilmədi, yenidən cəhd edin',
    );
  }

  /**
   * Debit transaction daxilində çağırılmalıdır (`db` = tx), əks halda paralel
   * ödənişlər limiti birlikdə aşa bilər.
   */
  async assertWithinDailyLimit(
    db: Prisma.TransactionClient,
    userId: number,
    cardId: number,
    accountId: number,
    amount: Prisma.Decimal,
  ): Promise<void> {
    const card = await db.card.findUnique({ where: { id: cardId } });

    if (!card) {
      throw new NotFoundException('Kart tapılmadı');
    }
    if (card.userId !== userId) {
      throw new ForbiddenException('Bu karta giriş icazəniz yoxdur');
    }
    if (card.accountId !== accountId) {
      throw new BadRequestException('Kart seçilmiş hesaba bağlı deyil');
    }
    if (card.status !== 'active') {
      throw new BadRequestException('Kart aktiv deyil');
    }

    const todaysSpend = await db.transaction.aggregate({
      where: {
        cardId: card.id,
        type: 'expense',
        status: 'completed',
        date: { gte: startOfBankDay() },
      },
      _sum: { amount: true },
    });

    const spentToday = new Prisma.Decimal(todaysSpend._sum.amount ?? 0);
    const dailyLimit = new Prisma.Decimal(card.dailyLimit);

    if (spentToday.plus(amount).gt(dailyLimit)) {
      const remaining = Prisma.Decimal.max(dailyLimit.minus(spentToday), 0);
      throw new BadRequestException(
        `Gündəlik kart limiti aşılıb. Bu gün üçün qalıq limit: ${remaining.toFixed(2)}`,
      );
    }
  }

  private generateExpiry(): string {
    const now = new Date();
    const year = (now.getFullYear() + 4).toString().slice(2);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${month}/${year}`;
  }
}
