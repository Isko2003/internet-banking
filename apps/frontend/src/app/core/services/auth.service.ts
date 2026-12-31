import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, defer, firstValueFrom, map, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CurrentUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoUrl?: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: CurrentUser;
}

export interface TwoFactorRequiredResponse {
  twoFactorRequired: true;
  sessionId: string;
  expiresAt: string;
}

export type LoginResult = AuthResponse | TwoFactorRequiredResponse;

export function isTwoFactorRequired(res: LoginResult): res is TwoFactorRequiredResponse {
  return (res as TwoFactorRequiredResponse).twoFactorRequired === true;
}

const REFRESH_LOCK_NAME = 'mybank-auth-refresh';
export const LAST_ACTIVITY_KEY = 'last_activity';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private readonly TOKEN_KEY = 'access_token';
  private readonly REFRESH_TOKEN_KEY = 'refresh_token';
  private readonly USER_KEY = 'current_user';

  private _isAuthenticated = signal<boolean>(!!localStorage.getItem(this.TOKEN_KEY));
  isAuthenticated = computed(() => this._isAuthenticated());

  private _currentUser = signal<CurrentUser | null>(
    JSON.parse(localStorage.getItem(this.USER_KEY) || 'null'),
  );
  currentUser = computed(() => this._currentUser());

  updateCurrentUser(updates: Partial<CurrentUser>) {
    const current = this._currentUser();
    if (!current) return;

    const updated = { ...current, ...updates };
    this._currentUser.set(updated);
    localStorage.setItem(this.USER_KEY, JSON.stringify(updated));
  }

  login(email: string, password: string): Observable<LoginResult> {
    return this.http
      .post<LoginResult>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        tap((res) => {
          if (!isTwoFactorRequired(res)) {
            this.persistSession(res);
          }
        }),
        catchError((err) => throwError(() => err)),
      );
  }

  verifyLoginTwoFactor(sessionId: string, code: string): Observable<CurrentUser> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login/verify-2fa`, {
        sessionId,
        code,
      })
      .pipe(
        tap((res) => this.persistSession(res)),
        map((res) => res.user),
        catchError((err) => throwError(() => err)),
      );
  }

  register(payload: RegisterPayload): Observable<CurrentUser> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, payload).pipe(
      tap((res) => this.persistSession(res)),
      map((res) => res.user),
      catchError((err) => throwError(() => err)),
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/users/me/password`, {
        currentPassword,
        newPassword,
      })
      .pipe(
        // The server revoked every old session, including the one of this device
        tap((res) => this.persistSession(res)),
        map(() => undefined),
      );
  }

  /** Emits a fresh access token. */
  refreshToken(): Observable<string> {
    const staleToken = this.getRefreshToken();

    // A refresh token works only once, so tabs must take turns.
    if (!navigator.locks) {
      return this.rotateRefreshToken(staleToken);
    }

    // `await` flattens the lock result, which some TypeScript DOM typings leave nested.
    return defer(
      async (): Promise<string> =>
        await navigator.locks.request(REFRESH_LOCK_NAME, () =>
          firstValueFrom(this.rotateRefreshToken(staleToken)),
        ),
    );
  }

  logout() {
    const refreshToken = this.getRefreshToken();
    this.clearSession();

    if (refreshToken) {
      // Best effort: the user is signed out locally even if this request fails.
      this.http
        .post(`${environment.apiUrl}/auth/logout`, { refreshToken })
        .subscribe({ error: () => undefined });
    }
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  getRefreshToken(): string | null {
    return localStorage.getItem(this.REFRESH_TOKEN_KEY);
  }

  private rotateRefreshToken(staleToken: string | null): Observable<string> {
    return defer(() => {
      // Another tab rotated the token or logged out while this one was waiting.
      if (this.getRefreshToken() !== staleToken) {
        const accessToken = this.getToken();
        if (accessToken) return of(accessToken);

        this.endSession();
        return throwError(() => new Error('Session ended'));
      }

      return this.http
        .post<AuthResponse>(`${environment.apiUrl}/auth/refresh`, { refreshToken: staleToken })
        .pipe(
          tap((res) => {
            // Do not revive a session that was ended while the request was in flight.
            if (this.getRefreshToken() === staleToken) {
              this.persistSession(res);
            }
          }),
          map((res) => res.accessToken),
          catchError((err: HttpErrorResponse) => {
            // Network or server errors must not sign the user out.
            if (err.status === 401) {
              this.endSession();
            }
            return throwError(() => err);
          }),
        );
    });
  }

  private persistSession(res: AuthResponse) {
    localStorage.setItem(this.TOKEN_KEY, res.accessToken);
    localStorage.setItem(this.REFRESH_TOKEN_KEY, res.refreshToken);
    localStorage.setItem(this.USER_KEY, JSON.stringify(res.user));
    this._isAuthenticated.set(true);
    this._currentUser.set(res.user);
  }

  private clearSession() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    this._isAuthenticated.set(false);
    this._currentUser.set(null);
  }

  private endSession() {
    this.clearSession();
    void this.router.navigate(['/login']);
  }
}
