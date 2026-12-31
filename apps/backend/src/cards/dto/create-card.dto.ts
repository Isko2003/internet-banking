import { IsEnum, IsInt, IsPositive } from 'class-validator';
import { CardType, PaymentSystem } from '@prisma/client';

export class CreateCardDto {
  @IsInt()
  @IsPositive()
  accountId: number;

  @IsEnum(CardType)
  type: CardType;

  @IsEnum(PaymentSystem)
  paymentSystem: PaymentSystem;
}
