import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsMoney } from '../../common/money';

export class UpdateTemplateDto {
  @IsOptional()
  @IsInt()
  debitAccountId?: number;

  @IsOptional()
  @IsInt()
  creditAccountId?: number;

  @IsOptional()
  @IsMoney()
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  comment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;
}
