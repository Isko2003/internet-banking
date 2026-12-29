import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserTransferDto } from './dto/create-user-transfer.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { OtpService } from '../otp/otp.service';
import { Prisma, UserTransfer, Account } from '@prisma/client';
import { roundMoney } from '../common/money';
import { randomUUID } from 'node:crypto';
import { isBankIban } from '../common/iban';
import { transferPayloadHash } from '../otp/transfer-payload-hash';

const USER_TRANSFER_FEE_RATE = 0.02;
const OTP_PURPOSE = 'user-transfer';

@Injectable()
export class UserTransfersService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private otpService: OtpService,
  ) {}

  private serialize(userTransfer: UserTransfer) {
    return {
      ...userTransfer,
      amount: Number(userTransfer.amount),
      fee: Number(userTransfer.fee),
    };
  }

  // Returns the account to credit, or null when the recipient is external.
  // Card numbers are stored masked, so only IBANs can be matched.
  private async findInternalRecipient(
    dto: CreateUserTransferDto,
    debitAccount: Account,
  ): Promise<Account | null> {
    if (dto.recipientType !== 'iban') return null;

    const iban = dto.recipientIdentifier.replace(/\s/g, '').toUpperCase();
    const recipient = await this.prisma.account.findUnique({
      where: { iban },
    });

    if (!recipient) {
      // An unknown IBAN of this bank would make the money disappear
      if (isBankIban(iban)) {
        throw new BadRequestException('Alıcı hesab tapılmadı');
      }
      return null;
    }
    if (recipient.userId === debitAccount.userId) {
      throw new BadRequestException(
        'Öz hesablarınız üçün "Köçürmələr" bölməsindən istifadə edin',
      );
    }
    if (recipient.status !== 'active') {
      throw new BadRequestException('Alıcı hesab aktiv deyil');
    }
    if (recipient.currency !== debitAccount.currency) {
      throw new BadRequestException('Alıcı hesabın valyutası fərqlidir');
    }

    return recipient;
  }

  async findAllForUser(userId: number) {
    const transfers = await this.prisma.userTransfer.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
    });
    return transfers.map((t) => this.serialize(t));
  }

  async findOne(userId: number, id: number) {
    const transfer = await this.prisma.userTransfer.findUnique({
      where: { id },
    });
    if (!transfer) throw new NotFoundException('Köçürmə tapılmadı');
    if (transfer.userId !== userId) {
      throw new ForbiddenException('Bu köçürməyə giriş icazəniz yoxdur');
    }
    return this.serialize(transfer);
  }

  async create(userId: number, dto: CreateUserTransferDto) {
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

    const amount = new Prisma.Decimal(dto.amount);
    const fee = roundMoney(amount.mul(USER_TRANSFER_FEE_RATE));
    const totalDebit = amount.plus(fee);

    if (new Prisma.Decimal(debitAccount.balance).lt(totalDebit)) {
      throw new BadRequestException('Balans kifayət deyil');
    }

    const recipient = await this.findInternalRecipient(dto, debitAccount);

    await this.otpService.consumeVerifiedSession(
      userId,
      dto.otpSessionId,
      OTP_PURPOSE,
      transferPayloadHash(dto),
    );

    const operationId = randomUUID();

    const result = await this.prisma.$transaction(async (tx) => {
      const debit = async () => {
        const debitUpdate = await tx.account.updateMany({
          where: { id: debitAccount.id, balance: { gte: totalDebit } },
          data: { balance: { decrement: totalDebit } },
        });

        if (debitUpdate.count === 0) {
          throw new BadRequestException('Balans kifayət deyil');
        }
      };

      const credit = async () => {
        if (!recipient) return;

        const creditUpdate = await tx.account.updateMany({
          where: { id: recipient.id, status: 'active' },
          data: { balance: { increment: amount } },
        });

        if (creditUpdate.count === 0) {
          throw new BadRequestException('Alıcı hesab aktiv deyil');
        }
      };

      // Lock account rows in id order to reduce deadlocks.
      if (recipient && recipient.id < debitAccount.id) {
        await credit();
        await debit();
      } else {
        await debit();
        await credit();
      }

      const userTransfer = await tx.userTransfer.create({
        data: {
          debitAccountId: debitAccount.id,
          userId,
          recipientType: dto.recipientType,
          recipientIdentifier: dto.recipientIdentifier,
          recipientName: dto.recipientName,
          amount: dto.amount,
          currency: debitAccount.currency,
          fee,
          purpose: dto.purpose,
          saveRecipient: dto.saveRecipient ?? false,
          status: 'completed',
          operationId,
        },
      });

      const transaction = await tx.transaction.create({
        data: {
          accountId: debitAccount.id,
          type: 'expense',
          amount: dto.amount,
          currency: debitAccount.currency,
          category: 'transfer',
          description: dto.purpose || `Köçürmə (${dto.recipientName})`,
          status: 'completed',
          operationId,
        },
      });

      if (fee.gt(0)) {
        await tx.transaction.create({
          data: {
            accountId: debitAccount.id,
            type: 'expense',
            amount: fee,
            currency: debitAccount.currency,
            category: 'fee',
            description: 'Köçürmə komissiyası',
            status: 'completed',
            operationId,
          },
        });
      }

      if (recipient) {
        await tx.transaction.create({
          data: {
            accountId: recipient.id,
            type: 'income',
            amount,
            currency: recipient.currency,
            category: 'transfer',
            description: dto.purpose || 'Daxil olan köçürmə',
            status: 'completed',
            operationId,
          },
        });
      }

      return { ...userTransfer, transactionId: transaction.id };
    });

    await this.notificationsService.createForUser(
      userId,
      `${dto.recipientName} adına ${dto.amount} ${debitAccount.currency} köçürüldü`,
      'transaction',
    );

    if (recipient) {
      await this.notificationsService.createForUser(
        recipient.userId,
        `Hesabınıza ${dto.amount} ${recipient.currency} daxil oldu`,
        'transaction',
      );
    }

    return this.serialize(result);
  }
}
