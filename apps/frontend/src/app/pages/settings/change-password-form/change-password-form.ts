import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { finalize } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

function passwordRules(group: AbstractControl): ValidationErrors | null {
  const { currentPassword, newPassword, confirmPassword } = group.value;
  if (confirmPassword && newPassword !== confirmPassword) return { mismatch: true };
  if (newPassword && newPassword === currentPassword) return { unchanged: true };
  return null;
}

@Component({
  selector: 'app-change-password-form',
  imports: [ReactiveFormsModule],
  templateUrl: './change-password-form.html',
})
export class ChangePasswordForm {
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private formBuilder = inject(NonNullableFormBuilder);

  form = this.formBuilder.group(
    {
      currentPassword: ['', [Validators.required, Validators.maxLength(72)]],
      newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordRules },
  );

  isSubmitting = signal(false);
  errorMessage = signal('');

  submit() {
    if (this.form.invalid || this.isSubmitting()) return;

    const { currentPassword, newPassword } = this.form.getRawValue();
    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.authService
      .changePassword(currentPassword, newPassword)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.form.reset();
          this.toastService.show('Şifrə dəyişdirildi', 'success');
        },
        error: (error: HttpErrorResponse) => {
          const message: unknown = error.error?.message;
          this.errorMessage.set(
            error.status === 400 && typeof message === 'string'
              ? message
              : 'Şifrəni dəyişmək mümkün olmadı. Yenidən cəhd edin.',
          );
        },
      });
  }
}
