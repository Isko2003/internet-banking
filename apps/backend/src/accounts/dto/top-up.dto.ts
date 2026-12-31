import { Max } from 'class-validator';
import { IsMoney } from '../../common/money';

export const MAX_TOP_UP = 1000;

export class TopUpDto {
  @IsMoney()
  @Max(MAX_TOP_UP)
  amount: number;
}
