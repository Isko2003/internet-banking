import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { deliverOtp } from './otp-delivery';

const OTP_TTL_MS = 2 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const INVALID_SESSION_MESSAGE =
  'OTP etibarsızdır: vaxtı bitib, istifadə olunub və ya cəhd limiti dolub. Yeni kod tələb edin.';

@Injectable()
export class OtpService {
  constructor(private prisma: PrismaService) {}

  async send(userId: number, purpose: string, payloadHash?: string) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    // Fails before anything is written if delivery is not configured
    const delivery = deliverOtp(userId, purpose, code);
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    // Only the newest code stays valid
    await this.prisma.otpSession.updateMany({
      where: { userId, purpose, consumed: false },
      data: { consumed: true },
    });
    const session = await this.prisma.otpSession.create({
      data: { userId, purpose, codeHash, expiresAt, payloadHash },
    });

    return {
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
      ...delivery,
    };
  }

  async verify(userId: number, sessionId: string, code: string) {
    await this.checkCode(sessionId, code, { userId });

    await this.prisma.otpSession.update({
      where: { sessionId },
      data: { verified: true },
    });

    return { message: 'OTP təsdiqləndi' };
  }

  async consumeVerifiedSession(
    userId: number,
    sessionId: string,
    purpose: string,
    payloadHash: string,
  ) {
    // One conditional UPDATE: parallel requests cannot use the same code twice
    const consumed = await this.prisma.otpSession.updateMany({
      where: {
        sessionId,
        userId,
        purpose,
        payloadHash,
        verified: true,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      data: { consumed: true },
    });

    if (consumed.count === 0) {
      throw new BadRequestException(
        'OTP bu əməliyyat üçün etibarlı deyil. Yeni kod tələb edin.',
      );
    }
  }

  async verifyAndConsumeLoginOtp(
    sessionId: string,
    code: string,
  ): Promise<number> {
    const session = await this.checkCode(sessionId, code, {
      purpose: 'login',
    });

    const consumed = await this.prisma.otpSession.updateMany({
      where: { sessionId, consumed: false },
      data: { verified: true, consumed: true },
    });
    if (consumed.count === 0) {
      throw new BadRequestException(INVALID_SESSION_MESSAGE);
    }

    return session.userId;
  }

  private async checkCode(
    sessionId: string,
    code: string,
    owner: Prisma.OtpSessionWhereInput,
  ) {
    // The attempt is counted before the comparison, so parallel guesses
    // cannot go past the limit
    const attempt = await this.prisma.otpSession.updateMany({
      where: {
        ...owner,
        sessionId,
        consumed: false,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count === 0) {
      throw new BadRequestException(INVALID_SESSION_MESSAGE);
    }

    const session = await this.prisma.otpSession.findUnique({
      where: { sessionId },
    });
    if (!session || !(await bcrypt.compare(code, session.codeHash))) {
      throw new BadRequestException('OTP kodu yanlışdır');
    }
    return session;
  }
}
