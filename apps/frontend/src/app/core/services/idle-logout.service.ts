import { DestroyRef, inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, LAST_ACTIVITY_KEY } from './auth.service';
import { SettingsService } from './settings.service';

const CHECK_INTERVAL_MS = 5_000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll'];

@Injectable({ providedIn: 'root' })
export class IdleLogoutService {
  private authService = inject(AuthService);
  private settingsService = inject(SettingsService);
  private router = inject(Router);

  /** Watches the user until `destroyRef` is destroyed. */
  watch(destroyRef: DestroyRef) {
    const onActivity = () => this.check(true);
    const options = { capture: true, passive: true };

    ACTIVITY_EVENTS.forEach((name) => document.addEventListener(name, onActivity, options));
    const timer = setInterval(() => this.check(false), CHECK_INTERVAL_MS);

    destroyRef.onDestroy(() => {
      ACTIVITY_EVENTS.forEach((name) => document.removeEventListener(name, onActivity, options));
      clearInterval(timer);
    });
  }

  private check(isActivity: boolean) {
    const minutes = this.settingsService.settings()?.inactivityTimeoutMinutes;
    if (!minutes) return;

    const now = Date.now();
    // Shared through localStorage, so activity in any tab keeps the session alive.
    const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    const expired = stored > 0 && now - stored >= minutes * 60_000;

    // A missing token means another tab already signed out.
    if (expired || !this.authService.getToken()) {
      this.authService.logout();
      void this.router.navigate(['/login']);
      return;
    }

    if (isActivity || !stored) {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    }
  }
}
