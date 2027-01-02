import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AccountService } from '../../core/services/account.service';
import { CardService } from '../../core/services/card.service';
import { TransactionService } from '../../core/services/transaction.service';
import { Account } from '../../core/models/account.model';
import { Card } from '../../core/models/card.model';
import { Transaction } from '../../core/models/transaction.model';
import { categoryLabel } from '../../core/constants/transaction-categories';
import {
  DEFAULT_CURRENCY,
  reportableTransactions,
  sumMoney,
  totalsByCurrency,
} from '../../core/utils/ledger';
import { Balance } from '../../shared/components/balance/balance';
import { ExchangeRates } from '../../shared/components/exchange-rates/exchange-rates';

const VISIBLE_ACCOUNTS = 3;

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, Balance, ExchangeRates],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  private accountService = inject(AccountService);
  private cardService = inject(CardService);
  private transactionService = inject(TransactionService);

  accounts = signal<Account[]>([]);
  cards = signal<Card[]>([]);
  recentTransactions = signal<Transaction[]>([]);
  private allTransactions = signal<Transaction[]>([]);

  isLoading = signal(true);
  hasError = signal(false);

  totals = computed(() => totalsByCurrency(this.accounts()));
  visibleAccounts = computed(() => this.accounts().slice(0, VISIBLE_ACCOUNTS));
  hiddenAccountCount = computed(() => this.accounts().length - this.visibleAccounts().length);

  /** Spending per category in the default currency, largest first. */
  spending = computed(() => {
    const expenses = reportableTransactions(this.allTransactions()).filter(
      (t) => t.type === 'expense' && t.currency === DEFAULT_CURRENCY,
    );
    const categories = [...new Set(expenses.map((t) => t.category))];
    const items = categories
      .map((category) => ({
        category,
        label: categoryLabel(category),
        amount: sumMoney(expenses.filter((t) => t.category === category).map((t) => t.amount)),
      }))
      .sort((a, b) => b.amount - a.amount);
    const largest = items[0]?.amount ?? 0;

    return items.map((item) => ({
      ...item,
      width: largest > 0 ? (item.amount / largest) * 100 : 0,
    }));
  });

  readonly currency = DEFAULT_CURRENCY;
  readonly categoryLabel = categoryLabel;

  constructor() {
    this.load();
  }

  load() {
    this.isLoading.set(true);
    this.hasError.set(false);

    forkJoin({
      accounts: this.accountService.getAccounts(),
      cards: this.cardService.getCards(),
      recent: this.transactionService.getRecent(5),
      all: this.transactionService.getTransactions(),
    }).subscribe({
      next: ({ accounts, cards, recent, all }) => {
        this.accounts.set(accounts);
        this.cards.set(cards);
        this.recentTransactions.set(recent);
        this.allTransactions.set(all);
        this.isLoading.set(false);
      },
      error: () => {
        this.hasError.set(true);
        this.isLoading.set(false);
      },
    });
  }
}
