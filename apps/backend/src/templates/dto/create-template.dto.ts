import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class CreateTemplateDto {
  @IsInt()
  debitAccountId: number;

  @IsInt()
  creditAccountId: number;

  @IsMoney()
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  comment?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;
}
