import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'crypto';
import ms from 'ms';
import type { StringValue } from 'ms';
import { AccountsService } from '../accounts/accounts.service';
import { toSafeUser } from '../common/safe-user';
import { OtpService } from '../otp/otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

interface JwtPayload {
  sub: number;
  email: string;
}

const LOGIN_OTP_PURPOSE = 'login';
const INVALID_CREDENTIALS_MESSAGE = 'Email və ya şifrə yanlışdır';
const INVALID_REFRESH_MESSAGE = 'Yanlış refresh token';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private accountsService: AccountsService,
    private otpService: OtpService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new ConflictException('Bu email artıq istifadə olunur');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password: hashedPassword,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
      },
    });

    await this.accountsService.create(user.id, {
      name: 'Əsas hesab',
      currency: 'AZN',
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { settings: true },
    });

    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    await this.checkPassword(user, dto.password);

    if (user.settings?.twoFactorEnabled) {
      const otp = await this.otpService.send(user.id, LOGIN_OTP_PURPOSE);
      return { twoFactorRequired: true, ...otp };
    }

    return this.buildAuthResponse(user);
  }

  async verifyLoginTwoFactor(sessionId: string, code: string) {
    const userId = await this.otpService.verifyAndConsumeLoginOtp(
      sessionId,
      code,
    );

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException();
    }
    return this.buildAuthResponse(user);
  }

  async refresh(refreshToken: string) {
    try {
      this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(refreshToken) },
      include: { user: true },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    // Tokens issued before families were introduced get one on first rotation.
    const familyId: string = storedToken.familyId ?? randomUUID();

    const session = await this.prisma.$transaction(async (tx) => {
      // Only one request can move the token from active to revoked.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: storedToken.id, revoked: false },
        data: { revoked: true, familyId },
      });

      if (count === 0) return null;

      return this.buildAuthResponse(storedToken.user, familyId, tx);
    });

    if (!session) {
      // Outside the transaction, so the revocation is not rolled back by the error.
      await this.revokeReusedFamily(storedToken.id);
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    return session;
  }

  async logout(refreshToken: string) {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(refreshToken) },
    });

    if (storedToken) {
      await this.prisma.refreshToken.updateMany({
        where: storedToken.familyId
          ? { familyId: storedToken.familyId }
          : { id: storedToken.id },
        data: { revoked: true },
      });
    }

    return { message: 'Çıxış edildi' };
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException();
    }

    try {
      // Same counter as login: a stolen session cannot guess the password
      await this.checkPassword(user, dto.currentPassword);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
      // 401 would make the frontend refresh the token and send the request again
      throw new BadRequestException('Cari şifrə yanlışdır');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'Yeni şifrə cari şifrədən fərqli olmalıdır',
      );
    }

    const password = await bcrypt.hash(dto.newPassword, 10);
    const activeSessions = { where: { userId, revoked: false } };

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { password },
      });

      // The second pass catches a token rotated while the first one was waiting
      await tx.refreshToken.updateMany({
        ...activeSessions,
        data: { revoked: true },
      });
      await tx.refreshToken.updateMany({
        ...activeSessions,
        data: { revoked: true },
      });

      // Only this device gets a new session
      return this.buildAuthResponse(updated, randomUUID(), tx);
    });
  }

  private async checkPassword(user: User, password: string): Promise<void> {
    const now = new Date();

    if (user.lockedUntil && user.lockedUntil > now) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    // An expired lock starts a fresh window of attempts.
    if (user.lockedUntil) {
      await this.prisma.user.updateMany({
        where: { id: user.id, lockedUntil: { lte: now } },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }

    // Reserve the attempt before comparing, so parallel requests cannot all guess.
    const { failedLoginCount } = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });

    const isValid =
      failedLoginCount <= MAX_LOGIN_ATTEMPTS &&
      (await bcrypt.compare(password, user.password));

    if (!isValid) {
      if (failedLoginCount >= MAX_LOGIN_ATTEMPTS) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { lockedUntil: new Date(now.getTime() + LOGIN_LOCK_MS) },
        });
        this.logger.warn(`Login locked for user ${user.id}`);
      }
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
  }

  private async revokeReusedFamily(tokenId: number): Promise<void> {
    const token = await this.prisma.refreshToken.findUnique({
      where: { id: tokenId },
    });
    if (!token?.familyId) return;

    await this.prisma.refreshToken.updateMany({
      where: { familyId: token.familyId, revoked: false },
      data: { revoked: true },
    });
    this.logger.warn(`Refresh token reuse detected for user ${token.userId}`);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async buildAuthResponse(
    user: User,
    familyId: string = randomUUID(),
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const payload: JwtPayload = { sub: user.id, email: user.email };

    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_EXPIRES_IN as StringValue,
    });

    const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN as StringValue;

    // jwtid keeps two tokens issued within the same second different.
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: refreshExpiresIn,
      jwtid: randomUUID(),
    });

    await db.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        familyId,
        expiresAt: new Date(Date.now() + ms(refreshExpiresIn)),
      },
    });

    return { accessToken, refreshToken, user: toSafeUser(user) };
  }
}
