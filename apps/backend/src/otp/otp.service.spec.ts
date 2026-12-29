import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { OtpService } from './otp.service';
import { transferPayloadHash } from './transfer-payload-hash';

describe('OtpService', () => {
  const otpSession = {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  };
  const service = new OtpService({ otpSession } as unknown as PrismaService);
  const originalDelivery = process.env.OTP_DELIVERY;

  beforeEach(() => {
    jest.resetAllMocks();
    otpSession.create.mockResolvedValue({ sessionId: 's', expiresAt: null });
    otpSession.updateMany.mockResolvedValue({ count: 1 });
  });

  afterAll(() => {
    process.env.OTP_DELIVERY = originalDelivery;
  });

  it('returns the code only in demo mode', async () => {
    process.env.OTP_DELIVERY = 'demo';

    const result = await service.send(1, 'login');

    expect(result.demoCode).toMatch(/^\d{6}$/);
  });

  it('writes nothing when delivery is not configured', async () => {
    delete process.env.OTP_DELIVERY;

    await expect(service.send(1, 'login')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(otpSession.create).not.toHaveBeenCalled();
  });

  it('consumes a session only for the confirmed payload', async () => {
    await service.consumeVerifiedSession(1, 's', 'user-transfer', 'hash');

    const [[args]] = otpSession.updateMany.mock.calls as [
      [{ where: object; data: object }],
    ];
    expect(args.where).toMatchObject({
      payloadHash: 'hash',
      verified: true,
      consumed: false,
    });
    expect(args.data).toEqual({ consumed: true });
  });

  it('rejects when the conditional update matches nothing', async () => {
    otpSession.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.consumeVerifiedSession(1, 's', 'user-transfer', 'hash'),
    ).rejects.toThrow(BadRequestException);
    await expect(service.verify(1, 's', '123456')).rejects.toThrow(
      BadRequestException,
    );
    expect(otpSession.findUnique).not.toHaveBeenCalled();
  });

  it('does not verify a wrong code', async () => {
    otpSession.findUnique.mockResolvedValue({
      codeHash: await bcrypt.hash('123456', 4),
    });

    await expect(service.verify(1, 's', '000000')).rejects.toThrow(
      BadRequestException,
    );
    expect(otpSession.update).not.toHaveBeenCalled();
  });
});

describe('transferPayloadHash', () => {
  const transfer = {
    debitAccountId: 1,
    recipientType: 'iban' as const,
    recipientIdentifier: 'AZ92NABZ0000000000000001',
    amount: 100,
  };

  it('ignores formatting but not the money details', () => {
    const hash = transferPayloadHash(transfer);

    expect(
      transferPayloadHash({
        ...transfer,
        recipientIdentifier: 'az92 nabz 0000 0000 0000 0001',
      }),
    ).toBe(hash);
    expect(transferPayloadHash({ ...transfer, amount: 1000 })).not.toBe(hash);
    expect(transferPayloadHash({ ...transfer, debitAccountId: 2 })).not.toBe(
      hash,
    );
  });
});
