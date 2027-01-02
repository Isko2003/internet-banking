import { Component, Input } from '@angular/core';
import { Transaction } from '../../../core/models/transaction.model';
import { DatePipe, DecimalPipe } from '@angular/common';
import { categoryLabel } from '../../../core/constants/transaction-categories';

@Component({
  selector: 'app-transaction-row',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './transaction-row.html',
  styleUrl: './transaction-row.css',
})
export class TransactionRow {
  @Input({ required: true }) transaction!: Transaction;

  readonly categoryLabel = categoryLabel;
}
