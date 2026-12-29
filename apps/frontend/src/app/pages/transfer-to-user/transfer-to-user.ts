import { Component, computed, inject, signal } from '@angular/core';
import { AccountService } from '../../core/services/account.service';
import { Account } from '../../core/models/account.model';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { luhnValidator } from '../../core/validators/luhn.validator';
import { ibanValidator } from '../../core/validators/iban.validator';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, startWith, Subscription, take } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { OtpService } from '../../core/services/otp.service';
import { UserTransfer } from '../../core/models/transfer-to-user-model';
import { UserTransferService } from '../../core/services/user-transfer.service';
import { OtpInput } from '../../shared/components/otp-input/otp-input';
import { RouterLink } from '@angular/router';

const FEE_PERCENT = 2;
const UNKNOWN_RESULT_MESSAGE =
  'Əməliyyatın nəticəsi məlum deyil. Təkrar göndərməzdən əvvəl əməliyyat tarixçəsini yoxlayın.';

@Component({
  selector: 'app-transfer-to-user',
  imports: [ReactiveFormsModule, OtpInput, RouterLink],
  templateUrl: './transfer-to-user.html',
  styleUrl: './transfer-to-user.css',
})
export class TransferToUser {
  private fb = inject(FormBuilder);
  private accountService = inject(AccountService);
  private otpService = inject(OtpService);
  private userTransferService = inject(UserTransferService);
  private resendTimer?: Subscription;

  accounts = signal<Account[]>([]);
  step = signal<'form' | 'otp' | 'success'>('form');
  sessionId = signal<string | null>(null);
  otpError = signal<string | null>(null);
  formError = signal<string | null>(null);
  resendCooldown = signal(0);
  isVerifying = signal(false);
  completedTransfer = signal<UserTransfer | null>(null);

  transferUserForm = this.fb.group({
    debitAccountId: [null as number | null, Validators.required],
    recipientType: ['card' as 'card' | 'iban', Validators.required],
    recipientIdentifier: ['', Validators.required],
    recipientName: ['', Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    purpose: [''],
    saveRecipient: [false],
  });

  otpForm = this.fb.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/), Validators.maxLength(6)]],
  });

  onFormNext() {
    if (this.transferUserForm.invalid) {
      this.transferUserForm.markAllAsTouched();
      return;
    }
    this.formError.set(null);
    this.otpError.set(null);
    this.otpForm.reset();

    this.requestOtp().subscribe({
      next: (res) => {
        this.sessionId.set(res.sessionId);
        this.step.set('otp');
        this.startResendCooldown();
      },
      error: (err: HttpErrorResponse) => {
        this.formError.set(this.errorMessage(err, 'Kod göndərilmədi. Yenidən cəhd edin.'));
      },
    });
  }

  onResendOtp() {
    if (this.resendCooldown() > 0) return;

    this.otpError.set(null);
    this.requestOtp().subscribe({
      next: (res) => {
        this.sessionId.set(res.sessionId);
        this.startResendCooldown();
      },
      error: (err: HttpErrorResponse) => {
        this.otpError.set(this.errorMessage(err, 'Kod göndərilmədi. Yenidən cəhd edin.'));
      },
    });
  }

  // The code is bound to these details, so they are sent with the request for it
  private requestOtp() {
    const values = this.transferUserForm.getRawValue();

    return this.otpService.sendOtp('user-transfer', {
      debitAccountId: values.debitAccountId!,
      recipientType: values.recipientType!,
      recipientIdentifier: values.recipientIdentifier!,
      amount: values.amount!,
    });
  }

  private startResendCooldown() {
    this.resendTimer?.unsubscribe();
    this.resendCooldown.set(30);

    this.resendTimer = interval(1000)
      .pipe(take(30))
      .subscribe(() => {
        this.resendCooldown.update((v) => v - 1);
      });
  }

  onBack() {
    this.step.set('form');
  }

  onOtpSubmit() {
    if (this.otpForm.invalid || this.isVerifying()) {
      return;
    }

    const sessionId = this.sessionId();
    const code = this.otpForm.value.otp;

    if (!sessionId || !code) return;

    this.isVerifying.set(true);
    this.otpError.set(null);

    this.otpService.verifyOtp(sessionId, code).subscribe({
      next: () => {
        const values = this.transferUserForm.value;

        this.userTransferService
          .sendTransfer({
            debitAccountId: values.debitAccountId!,
            recipientType: values.recipientType!,
            recipientIdentifier: values.recipientIdentifier!,
            recipientName: values.recipientName!,
            amount: values.amount!,
            otpSessionId: sessionId,
            purpose: values.purpose || '',
            saveRecipient: values.saveRecipient || false,
          })
          .subscribe({
            next: (res) => {
              this.completedTransfer.set(res);
              this.isVerifying.set(false);
              this.step.set('success');
            },
            error: (err: HttpErrorResponse) => {
              this.isVerifying.set(false);
              this.showTransferError(err);
            },
          });
      },
      error: (err) => {
        this.isVerifying.set(false);
        this.otpError.set(err.error?.message || 'Yanlış kod');
      },
    });
  }

  private showTransferError(err: HttpErrorResponse) {
    const isUnknown = err.status === 0 || err.status >= 500;

    this.formError.set(
      isUnknown ? UNKNOWN_RESULT_MESSAGE : this.errorMessage(err, 'Köçürmə uğursuz oldu'),
    );
    this.otpForm.reset();
    this.step.set('form');
  }

  private errorMessage(err: HttpErrorResponse, fallback: string): string {
    const message = err.error?.message;
    return typeof message === 'string' ? message : fallback;
  }

  detectBank(cardNumber: string): string {
    const digitsOnly = cardNumber.replace(/\s/g, '');
    const masterCardCheck = digitsOnly.slice(0, 2);

    if (digitsOnly.startsWith('4')) {
      return 'Visa';
    }

    if (Number(masterCardCheck) >= 51 && Number(masterCardCheck) <= 55) {
      return 'Mastercard';
    }

    return 'Namelum';
  }

  onCardNumberInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\s/g, '');

    const formatted = digitsOnly.replace(/(\d{4})(?=\d)/g, '$1 ');

    this.transferUserForm.patchValue({ recipientIdentifier: formatted }, { emitEvent: false });
  }

  formValues = toSignal(this.transferUserForm.valueChanges, {
    initialValue: this.transferUserForm.value,
  });

  private amountInCents = computed(() => Math.round((this.formValues()?.amount ?? 0) * 100));
  private feeInCents = computed(() => Math.round((this.amountInCents() * FEE_PERCENT) / 100));

  fee = computed(() => this.feeInCents() / 100);

  totalDebit = computed(() => (this.amountInCents() + this.feeInCents()) / 100);

  constructor() {
    this.accountService.getAccounts().subscribe((accounts) => {
      this.accounts.set(accounts);
    });

    this.transferUserForm
      .get('recipientType')
      ?.valueChanges.pipe(startWith(this.transferUserForm.get('recipientType')?.value))
      .subscribe((type) => {
        const identifierControl = this.transferUserForm.get('recipientIdentifier');

        if (type === 'card') {
          identifierControl?.setValidators([Validators.required, luhnValidator()]);
        } else {
          identifierControl?.setValidators([Validators.required, ibanValidator()]);
        }

        identifierControl?.updateValueAndValidity();
      });
  }
}
