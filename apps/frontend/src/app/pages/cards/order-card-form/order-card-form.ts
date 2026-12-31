import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account } from '../../../core/models/account.model';
import { Card } from '../../../core/models/card.model';
import { AccountService } from '../../../core/services/account.service';
import { CardService } from '../../../core/services/card.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-order-card-form',
  imports: [FormsModule],
  templateUrl: './order-card-form.html',
})
export class OrderCardForm {
  private accountService = inject(AccountService);
  private cardService = inject(CardService);
  private toastService = inject(ToastService);

  created = output<Card>();

  isOpen = signal(false);
  accounts = signal<Account[]>([]);
  accountId = signal<number | null>(null);
  type = signal<Card['type']>('debit');
  paymentSystem = signal<Card['paymentSystem']>('Visa');
  isLoadingAccounts = signal(false);
  isSubmitting = signal(false);
  errorMessage = signal('');

  canSubmit = computed(() => this.accountId() !== null && !this.isSubmitting());

  open() {
    this.isOpen.set(true);
    this.loadAccounts();
  }

  close() {
    this.isOpen.set(false);
    this.accountId.set(null);
    this.type.set('debit');
    this.paymentSystem.set('Visa');
    this.errorMessage.set('');
  }

  submit() {
    const accountId = this.accountId();
    if (accountId === null || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.cardService
      .createCard({ accountId, type: this.type(), paymentSystem: this.paymentSystem() })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (card) => {
          this.created.emit(card);
          this.toastService.show('Kart sifariş edildi', 'success');
          this.close();
        },
        error: (error: HttpErrorResponse) => {
          const message: unknown = error.error?.message;
          this.errorMessage.set(
            error.status === 400 && typeof message === 'string'
              ? message
              : 'Kartı sifariş etmək mümkün olmadı. Yenidən cəhd edin.',
          );
        },
      });
  }

  private loadAccounts() {
    this.isLoadingAccounts.set(true);

    this.accountService
      .getAccounts()
      .pipe(finalize(() => this.isLoadingAccounts.set(false)))
      .subscribe({
        next: (accounts) => {
          const active = accounts.filter((account) => account.status === 'active');
          this.accounts.set(active);
          this.accountId.set(active[0]?.id ?? null);
        },
        error: () => {
          this.errorMessage.set('Hesabları yükləmək mümkün olmadı.');
        },
      });
  }
}
