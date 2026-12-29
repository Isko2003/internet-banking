import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class OtpTransferDto {
  @IsInt()
  debitAccountId: number;

  @IsIn(['card', 'iban'])
  recipientType: 'card' | 'iban';

  @IsString()
  @IsNotEmpty()
  recipientIdentifier: string;

  @IsMoney()
  amount: number;
}

export class SendOtpDto {
  @IsIn(['user-transfer'])
  purpose: 'user-transfer';

  @IsDefined()
  @ValidateNested()
  @Type(() => OtpTransferDto)
  transfer: OtpTransferDto;
}
