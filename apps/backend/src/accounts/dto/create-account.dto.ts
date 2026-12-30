import { Transform, TransformFnParams } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

const SUPPORTED_CURRENCIES = ['AZN', 'USD', 'EUR'];
export const ACCOUNT_NAME_MAX_LENGTH = 40;

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : (value as unknown);
}

export class CreateAccountDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNT_NAME_MAX_LENGTH)
  name: string;

  @IsString()
  @IsIn(SUPPORTED_CURRENCIES)
  currency: string;
}
