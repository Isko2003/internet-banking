import { Component, computed, inject, Input, OnInit, signal } from '@angular/core';
import { AccountService } from '../../core/services/account.service';
import { Account } from '../../core/models/account.model';
import { RouterLink } from '@angular/router';
import { DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { TransactionService } from '../../core/services/transaction.service';
import { Transaction } from '../../core/models/transaction.model';
import { TransactionRow } from '../../shared/components/transaction-row/transaction-row';
import { Balance } from '../../shared/components/balance/balance';
import { categoryLabel } from '../../core/constants/transaction-categories';
import { downloadCsv, toCsv } from '../../core/utils/csv';
import { sumMoney } from '../../core/utils/ledger';
import { TopUpForm } from './top-up-form/top-up-form';

@Component({
  selector: 'app-account-detail',
  imports: [RouterLink, DatePipe, DecimalPipe, TransactionRow, Balance, TopUpForm],
  templateUrl: './account-detail.html',
  styleUrl: './account-detail.css',
})
export class AccountDetail implements OnInit {
  private accountService = inject(AccountService);
  private transactionService = inject(TransactionService);

  @Input() id!: string;

  account = signal<Account | null>(null);
  transactions = signal<Transaction[]>([]);
  isLoading = signal(true);
  hasError = signal(false);

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    forkJoin({
      account: this.accountService.getAccountById(this.id),
      transactions: this.transactionService.getTransactionByAccId(Number(this.id)),
    }).subscribe({
      next: ({ account, transactions }) => {
        this.account.set(account);
        this.transactions.set(transactions);
        this.isLoading.set(false);
      },
      error: () => {
        this.hasError.set(true);
        this.isLoading.set(false);
      },
    });
  }

  onDownloadStatement() {
    const account = this.account();
    if (!account) return;

    const rows = this.transactions().map((t) => [
      t.date,
      t.description,
      categoryLabel(t.category),
      t.type,
      t.amount,
      t.currency,
      t.status,
    ]);
    const header = ['Date', 'Description', 'Category', 'Type', 'Amount', 'Currency', 'Status'];

    downloadCsv(`statement-account-${account.id}.csv`, toCsv([header, ...rows]));
  }

  totalIncoming = computed(() => this.totalOf('income'));

  totalOutgoing = computed(() => this.totalOf('expense'));

  private totalOf(type: Transaction['type']): number {
    return sumMoney(
      this.transactions()
        .filter((t) => t.type === type && t.status === 'completed')
        .map((t) => t.amount),
    );
  }
}
