import { applyDecorators } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsNumber, IsPositive, Max } from 'class-validator';

export const MAX_AMOUNT = 1_000_000_000;

/** Client-dən gələn pul məbləği: müsbət, ən çox 2 onluq, yuxarı həddi var. */
export function IsMoney(): PropertyDecorator {
  return applyDecorators(
    IsNumber({ maxDecimalPlaces: 2 }),
    IsPositive(),
    Max(MAX_AMOUNT),
  );
}

/** Pulu qəpiyə qədər yuvarlaqlaşdırır (0.005 yuxarı). */
export function roundMoney(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
