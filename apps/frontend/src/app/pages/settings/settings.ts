import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UserSettings } from '../../core/models/user-settings.model';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { ChangePasswordForm } from './change-password-form/change-password-form';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, ChangePasswordForm],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit {
  private settingsService = inject(SettingsService);
  private toastService = inject(ToastService);

  settings = this.settingsService.settings;

  ngOnInit() {
    this.settingsService.loadSettings();
  }

  onToggle(field: 'notificationsEnabled' | 'balanceHidden' | 'twoFactorEnabled') {
    const current = this.settings();
    if (!current) return;

    this.save({ [field]: !current[field] });
  }

  onThemeChange(theme: 'light' | 'dark') {
    this.save({ theme });
  }

  onInactivityTimeoutChange(minutes: number) {
    this.save({ inactivityTimeoutMinutes: minutes });
  }

  // Success is reported only after the server has accepted the change.
  private save(updates: Partial<UserSettings>) {
    this.settingsService.updateSettings(updates).subscribe({
      next: () => this.toastService.show('Parametr yeniləndi', 'success'),
      error: () => this.toastService.show('Parametr yadda saxlanılmadı', 'error'),
    });
  }
}
