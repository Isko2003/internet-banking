import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { UserSettings } from '../models/user-settings.model';
import { AuthService } from './auth.service';
import { IdleLogoutService } from './idle-logout.service';
import { SettingsService } from './settings.service';

const MINUTE = 60_000;

describe('IdleLogoutService', () => {
  let logout: ReturnType<typeof vi.spyOn>;
  let destroy: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem('access_token', 'token');

    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SettingsService).settings.set({ inactivityTimeoutMinutes: 5 } as UserSettings);

    const destroyRef = {
      onDestroy: (callback: () => void) => {
        destroy = callback;
        return () => undefined;
      },
    } as DestroyRef;
    TestBed.inject(IdleLogoutService).watch(destroyRef);
  });

  afterEach(() => {
    destroy();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('logs out after the chosen time without activity', () => {
    vi.advanceTimersByTime(4 * MINUTE);
    expect(logout).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2 * MINUTE);
    expect(logout).toHaveBeenCalled();
  });

  it('keeps the session while the user is active', () => {
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(3 * MINUTE);
      document.dispatchEvent(new Event('keydown'));
    }

    expect(logout).not.toHaveBeenCalled();
  });
});
