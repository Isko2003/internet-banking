import { Component, computed, inject, signal } from '@angular/core';
import { TransactionService } from '../../core/services/transaction.service';
import { AccountService } from '../../core/services/account.service';
import { Transaction } from '../../core/models/transaction.model';
import { Account } from '../../core/models/account.model';
import { forkJoin } from 'rxjs';
import { CategoryPieChart } from '../../shared/components/category-pie-chart/category-pie-chart';
import { MonthlyTrendChart } from '../../shared/components/monthly-trend-chart/monthly-trend-chart';
import { TransactionRow } from '../../shared/components/transaction-row/transaction-row';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { categoryLabel } from '../../core/constants/transaction-categories';
import {
  DEFAULT_CURRENCY,
  reportableTransactions,
  sumMoney,
  toMonthKey,
  totalsByCurrency,
} from '../../core/utils/ledger';

@Component({
  selector: 'app-analytics',
  imports: [CategoryPieChart, MonthlyTrendChart, TransactionRow, CurrencyPipe, FormsModule],
  templateUrl: './analytics.html',
  styleUrl: './analytics.css',
})
export class Analytics {
  private transactionService = inject(TransactionService);
  private accountService = inject(AccountService);

  transactions = signal<Transaction[]>([]);
  accounts = signal<Account[]>([]);
  isLoading = signal(false);
  hasError = signal(false);

  selectedCurrency = signal(DEFAULT_CURRENCY);
  selectedAccountId = signal<number | 'all'>('all');
  selectedMonth = signal<string>(toMonthKey(new Date()));

  currencies = computed(() => totalsByCurrency(this.accounts()).map((t) => t.currency));
  currencyAccounts = computed(() =>
    this.accounts().filter((a) => a.currency === this.selectedCurrency()),
  );

  constructor() {
    this.loadData();
  }

  private loadData(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    forkJoin({
      transactions: this.transactionService.getTransactions(),
      accounts: this.accountService.getAccounts(),
    }).subscribe({
      next: ({ accounts, transactions }) => {
        this.accounts.set(accounts);
        this.transactions.set(transactions);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Data yüklənərkən xəta baş verdi:', err);
        this.hasError.set(true);
        this.isLoading.set(false);
      },
    });
  }

  onCurrencyChange(currency: string): void {
    this.selectedCurrency.set(currency);
    this.selectedAccountId.set('all');
  }

  // Every figure on the page is based on this list: one currency, optionally one account.
  private scopedTransactions = computed(() => {
    const currency = this.selectedCurrency();
    const accountId = this.selectedAccountId();

    // Own transfers are detected on the full list, before narrowing to one account.
    return reportableTransactions(this.transactions()).filter(
      (t) => t.currency === currency && (accountId === 'all' || t.accountId === accountId),
    );
  });

  filteredTransactions = computed(() => this.transactionsOfMonth(this.selectedMonth()));

  summary = computed(() => {
    const current = this.filteredTransactions();
    const [year, month] = this.selectedMonth().split('-').map(Number);
    const previous = this.transactionsOfMonth(toMonthKey(new Date(year, month - 2)));

    const totalIncome = this.totalOf(current, 'income');
    const totalExpense = this.totalOf(current, 'expense');
    const previousMonthExpense = this.totalOf(previous, 'expense');

    const expenseChangePercent =
      previousMonthExpense > 0
        ? Number((((totalExpense - previousMonthExpense) / previousMonthExpense) * 100).toFixed(1))
        : null;

    return {
      totalIncome,
      totalExpense,
      difference: sumMoney([totalIncome, -totalExpense]),
      previousMonthExpense,
      expenseChangePercent,
    };
  });

  categoryBreakdown = computed(() => {
    const expenses = this.filteredTransactions().filter((t) => t.type === 'expense');
    const totalExpense = this.totalOf(expenses, 'expense');

    return [...new Set(expenses.map((t) => t.category))].map((category) => {
      const amount = sumMoney(expenses.filter((t) => t.category === category).map((t) => t.amount));

      return {
        category: categoryLabel(category),
        amount,
        percentage: totalExpense > 0 ? Number(((amount / totalExpense) * 100).toFixed(1)) : 0,
      };
    });
  });

  topTransactions = computed(() =>
    this.filteredTransactions()
      .filter((t) => t.type === 'expense')
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  );

  monthlyTrend = computed(() => {
    const [year, month] = this.selectedMonth().split('-').map(Number);

    return [5, 4, 3, 2, 1, 0].map((monthsAgo) => {
      const monthKey = toMonthKey(new Date(year, month - 1 - monthsAgo));
      const transactions = this.transactionsOfMonth(monthKey);

      return {
        month: monthKey,
        income: this.totalOf(transactions, 'income'),
        expense: this.totalOf(transactions, 'expense'),
      };
    });
  });

  private transactionsOfMonth(monthKey: string): Transaction[] {
    return this.scopedTransactions().filter((t) => toMonthKey(t.date) === monthKey);
  }

  private totalOf(transactions: Transaction[], type: Transaction['type']): number {
    return sumMoney(transactions.filter((t) => t.type === type).map((t) => t.amount));
  }
}
