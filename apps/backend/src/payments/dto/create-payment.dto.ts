import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class CreatePaymentDto {
  @IsInt()
  debitAccountId: number;

  @IsOptional()
  @IsInt()
  cardId?: number;

  @IsInt()
  providerId: number;

  @IsObject()
  fields: Record<string, string>;

  @IsMoney()
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}
