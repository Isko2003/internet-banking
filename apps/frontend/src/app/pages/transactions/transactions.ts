import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TransactionService } from '../../core/services/transaction.service';
import { Transaction } from '../../core/models/transaction.model';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccountService } from '../../core/services/account.service';
import { Pagination } from '../../shared/components/pagination/pagination';
import { ActivatedRoute, Router } from '@angular/router';
import { RelativeDatePipe } from '../../shared/pipes/relative-date-pipe';
import { HighlightAmount } from '../../shared/directives/highlight-amount';
import { categoryLabel, TRANSACTION_CATEGORIES } from '../../core/constants/transaction-categories';

@Component({
  selector: 'app-transactions',
  imports: [ReactiveFormsModule, Pagination, RelativeDatePipe, HighlightAmount],
  templateUrl: './transactions.html',
  styleUrl: './transactions.css',
})
export class Transactions {
  private fb = inject(FormBuilder);
  private transactionService = inject(TransactionService);
  private destroyRef = inject(DestroyRef);
  private accountService = inject(AccountService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  accountsMap = signal<Map<number, string>>(new Map());
  transactions = signal<Transaction[]>([]);
  totalCount = signal(0);
  isLoading = signal(true);
  hasError = signal(false);

  currentPage = signal(1);
  pageSize = 10;

  readonly categories = TRANSACTION_CATEGORIES;
  readonly categoryLabel = categoryLabel;

  filterForm = this.fb.group({
    search: [''],
    status: ['all'],
    category: ['all'],
    dateFrom: [''],
    dateTo: [''],
    minAmount: [''],
    maxAmount: [''],
  });

  private pageChange$ = new Subject<number>();

  constructor() {
    const params = this.route.snapshot.queryParamMap;

    this.filterForm.patchValue(
      {
        search: params.get('search') || '',
        status: params.get('status') || 'all',
        category: params.get('category') || 'all',
        dateFrom: params.get('dateFrom') || '',
        dateTo: params.get('dateTo') || '',
        minAmount: params.get('minAmount') || '',
        maxAmount: params.get('maxAmount') || '',
      },
      { emitEvent: false },
    );

    this.currentPage.set(Number(params.get('page')) || 1);

    this.accountService.getAccounts().subscribe((accounts) => {
      const map = new Map(accounts.map((a) => [a.id, a.name]));
      this.accountsMap.set(map);
    });

    this.watchTransactions();
  }

  // One stream for every reload, so a newer request always cancels the older one.
  private watchTransactions() {
    const filterChanges$ = this.filterForm.valueChanges.pipe(
      debounceTime(400),
      distinctUntilChanged((prev, curr) => JSON.stringify(prev) === JSON.stringify(curr)),
      tap(() => {
        this.currentPage.set(1);
        this.updateUrl(1);
      }),
      map(() => 1),
    );

    merge(filterChanges$, this.pageChange$)
      .pipe(
        startWith(this.currentPage()),
        tap(() => {
          this.isLoading.set(true);
          this.hasError.set(false);
        }),
        switchMap((page) =>
          this.transactionService
            .getPaginated(this.buildQuery(page))
            // Caught here, so one failed request does not end the stream.
            .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.hasError.set(result === null);
        this.transactions.set(result?.data ?? []);
        this.totalCount.set(result?.totalCount ?? 0);
        this.isLoading.set(false);
      });
  }

  private buildQuery(page: number) {
    const values = this.filterForm.value;

    return {
      page,
      limit: this.pageSize,
      search: values.search,
      status: values.status !== 'all' ? values.status : undefined,
      category: values.category !== 'all' ? values.category : undefined,
      dateFrom: values.dateFrom || undefined,
      dateTo: values.dateTo || undefined,
      minAmount: values.minAmount || undefined,
      maxAmount: values.maxAmount || undefined,
    };
  }

  private updateUrl(page: number) {
    const values = this.filterForm.value;

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: values.search || null,
        status: values.status !== 'all' ? values.status : null,
        category: values.category !== 'all' ? values.category : null,
        dateFrom: values.dateFrom || null,
        dateTo: values.dateTo || null,
        minAmount: values.minAmount || null,
        maxAmount: values.maxAmount || null,
        page: page > 1 ? page : null,
      },
      queryParamsHandling: 'merge',
    });
  }

  getAccountName(accountId: number): string {
    return this.accountsMap().get(accountId) || `Hesab #${accountId}`;
  }

  onPageChange(page: number) {
    this.currentPage.set(page);
    this.updateUrl(page);
    this.pageChange$.next(page);
  }

  goToDetail(id: number) {
    this.router.navigate(['/transactions', id]);
  }

  onResetFilters() {
    this.filterForm.reset({
      search: '',
      status: 'all',
      category: 'all',
      dateFrom: '',
      dateTo: '',
      minAmount: '',
      maxAmount: '',
    });
  }
}
