import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormsModule, // ⬅️ yeni (ngModel üçün)
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService, isTwoFactorRequired } from '../../../core/services/auth.service';
import { Router, RouterLink } from '@angular/router';
import { OtpInput } from '../../../shared/components/otp-input/otp-input'; // ⬅️ yeni

@Component({
  selector: 'app-login',
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink, OtpInput],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  failedAttempts = signal(0);
  isLocked = signal(false);
  lockoutSeconds = signal(0);

  twoFactorSessionId = signal<string | null>(null);
  otpCode = signal('');
  otpError = signal<string | null>(null);

  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), this.passwordStrengthValidator]],
    rememberMe: false,
  });

  private passwordStrengthValidator(control: AbstractControl) {
    const value = control.value || '';
    const hasLetter = /[a-zA-Z]/.test(value);
    const hasDigit = /[0-9]/.test(value);
    if (!value) return null;
    return hasLetter && hasDigit ? null : { weakPassword: true };
  }

  get email() {
    return this.loginForm.get('email');
  }

  get password() {
    return this.loginForm.get('password');
  }

  onSubmit() {
    if (this.loginForm.invalid || this.isLocked()) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const email = this.loginForm.value.email!;
    const password = this.loginForm.value.password!;

    this.authService.login(email, password).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (isTwoFactorRequired(res)) {
          this.twoFactorSessionId.set(res.sessionId);
          return;
        }
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(
          'Email və ya şifrə yanlışdır. Çox sayda uğursuz cəhddən sonra giriş 15 dəqiqəlik bağlanır.',
        );
        this.failedAttempts.update((v) => v + 1);
        if (this.failedAttempts() >= 10) {
          this.startLockout();
        }
      },
    });
  }

  onSubmitOtp() {
    const sessionId = this.twoFactorSessionId();
    const code = this.otpCode();
    if (!sessionId || code.length !== 6) return;

    this.isLoading.set(true);
    this.otpError.set(null);

    this.authService.verifyLoginTwoFactor(sessionId, code).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.isLoading.set(false);
        this.otpError.set('OTP kodu yanlışdır və ya vaxtı bitib');
      },
    });
  }

  private startLockout() {
    this.isLocked.set(true);
    this.lockoutSeconds.set(30);

    const interval = setInterval(() => {
      this.lockoutSeconds.update((v) => v - 1);
      if (this.lockoutSeconds() <= 0) {
        clearInterval(interval);
        this.isLocked.set(false);
        this.failedAttempts.set(0);
      }
    }, 1000);
  }
}
