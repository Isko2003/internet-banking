import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account, AccountCurrency } from '../../../core/models/account.model';
import { AccountService } from '../../../core/services/account.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-open-account-form',
  imports: [FormsModule],
  templateUrl: './open-account-form.html',
})
export class OpenAccountForm {
  private accountService = inject(AccountService);
  private toastService = inject(ToastService);

  created = output<Account>();

  readonly currencies: AccountCurrency[] = ['AZN', 'USD', 'EUR'];

  isOpen = signal(false);
  name = signal('');
  currency = signal<AccountCurrency>('AZN');
  isSubmitting = signal(false);
  errorMessage = signal('');

  canSubmit = computed(() => this.name().trim().length > 0 && !this.isSubmitting());

  open() {
    this.isOpen.set(true);
  }

  close() {
    this.isOpen.set(false);
    this.name.set('');
    this.currency.set('AZN');
    this.errorMessage.set('');
  }

  submit() {
    if (!this.canSubmit()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.accountService
      .createAccount({ name: this.name().trim(), currency: this.currency() })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (account) => {
          this.created.emit(account);
          this.toastService.show('Hesab açıldı', 'success');
          this.close();
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(this.toMessage(error));
        },
      });
  }

  private toMessage(error: HttpErrorResponse): string {
    const message: unknown = error.error?.message;
    if (error.status === 400 && typeof message === 'string') return message;
    return 'Hesabı açmaq mümkün olmadı. Yenidən cəhd edin.';
  }
}
