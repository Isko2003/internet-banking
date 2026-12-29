import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class CreateTransferDto {
  @IsInt()
  debitAccountId: number;

  @IsInt()
  creditAccountId: number;

  @IsMoney()
  amount: number;

  /**
   * @deprecated Server bu dəyəri nəzərə almır. Frontend göndərməyi dayandırandan
   * sonra silinəcək (indi silinsə, köhnə frontend 400 alar).
   */
  @IsOptional()
  @IsNumber()
  @IsPositive()
  exchangeRate?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  comment?: string;
}
