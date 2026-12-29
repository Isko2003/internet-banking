import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class CreateUserTransferDto {
  @IsInt()
  debitAccountId: number;

  @IsIn(['card', 'iban'])
  recipientType: 'card' | 'iban';

  @IsString()
  @IsNotEmpty()
  recipientIdentifier: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  recipientName: string;

  @IsMoney()
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  purpose?: string;

  @IsOptional()
  @IsBoolean()
  saveRecipient?: boolean;

  @IsString()
  @IsNotEmpty()
  otpSessionId: string;
}
