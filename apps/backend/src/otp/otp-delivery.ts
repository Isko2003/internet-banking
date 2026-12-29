import { Logger, ServiceUnavailableException } from '@nestjs/common';

const logger = new Logger('OtpDelivery');

// OTP_DELIVERY: "log" for local development, "demo" for the public simulation.
// A real e-mail or SMS provider would be added here.
export function deliverOtp(
  userId: number,
  purpose: string,
  code: string,
): { demoCode?: string } {
  switch (process.env.OTP_DELIVERY) {
    case 'log':
      logger.log(`user=${userId} purpose=${purpose} code=${code}`);
      return {};
    case 'demo':
      return { demoCode: code };
    default:
      // Fail closed: never guess where a secret should go
      throw new ServiceUnavailableException(
        'OTP göndərişi konfiqurasiya olunmayıb',
      );
  }
}
