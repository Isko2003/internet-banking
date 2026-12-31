import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AccountService } from '../../../core/services/account.service';
import { ToastService } from '../../../core/services/toast.service';

const MAX_TOP_UP = 1000;

@Component({
  selector: 'app-top-up-form',
  imports: [FormsModule],
  templateUrl: './top-up-form.html',
})
export class TopUpForm {
  private accountService = inject(AccountService);
  private toastService = inject(ToastService);

  accountId = input.required<number>();
  currency = input.required<string>();
  toppedUp = output<void>();

  readonly maxAmount = MAX_TOP_UP;

  amount = signal<number | null>(null);
  isSubmitting = signal(false);
  errorMessage = signal('');

  isValidAmount = computed(() => {
    const amount = this.amount();
    if (amount === null || amount <= 0 || amount > MAX_TOP_UP) return false;
    return /^\d+(\.\d{1,2})?$/.test(String(amount));
  });

  canSubmit = computed(() => this.isValidAmount() && !this.isSubmitting());

  submit() {
    const amount = this.amount();
    if (amount === null || !this.canSubmit()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.accountService
      .topUp(this.accountId(), amount)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.amount.set(null);
          this.toastService.show('Balans artırıldı', 'success');
          this.toppedUp.emit();
        },
        error: (error: HttpErrorResponse) => {
          const message: unknown = error.error?.message;
          const isExpected = error.status === 400 || error.status === 403;
          this.errorMessage.set(
            isExpected && typeof message === 'string'
              ? message
              : 'Balansı artırmaq mümkün olmadı. Əməliyyat tarixçəsini yoxlayın.',
          );
        },
      });
  }
}
