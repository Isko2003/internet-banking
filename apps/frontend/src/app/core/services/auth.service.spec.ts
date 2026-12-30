import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const REFRESH_URL = `${environment.apiUrl}/auth/refresh`;
const LOGOUT_URL = `${environment.apiUrl}/auth/logout`;

const session = {
  accessToken: 'new-access',
  refreshToken: 'new-refresh',
  user: { id: 1, email: 'user@example.com', firstName: 'Test', lastName: 'User' },
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('access_token', 'old-access');
    localStorage.setItem('refresh_token', 'old-refresh');

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    Reflect.deleteProperty(navigator, 'locks');
  });

  it('revokes the refresh token on the server when logging out', () => {
    service.logout();

    const req = http.expectOne(LOGOUT_URL);
    expect(req.request.body).toEqual({ refreshToken: 'old-refresh' });
    req.flush({});
    expect(service.getToken()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('stores the rotated tokens after a refresh', async () => {
    const result = firstValueFrom(service.refreshToken());
    http.expectOne(REFRESH_URL).flush(session);

    await expect(result).resolves.toBe('new-access');
    expect(service.getRefreshToken()).toBe('new-refresh');
  });

  it('ends the session when the server rejects the refresh token', async () => {
    const result = firstValueFrom(service.refreshToken());
    http.expectOne(REFRESH_URL).flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(result).rejects.toBeTruthy();
    expect(service.getRefreshToken()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('keeps the session when the server is unavailable', async () => {
    const result = firstValueFrom(service.refreshToken());
    http.expectOne(REFRESH_URL).flush(null, { status: 500, statusText: 'Server Error' });

    await expect(result).rejects.toBeTruthy();
    expect(service.getRefreshToken()).toBe('old-refresh');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not revive a session ended while a refresh was in flight', () => {
    service.refreshToken().subscribe();
    const refresh = http.expectOne(REFRESH_URL);

    service.logout();
    http.expectOne(LOGOUT_URL).flush({});
    refresh.flush(session);

    expect(service.getToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
  });

  it('reuses the tokens another tab rotated while waiting for the lock', async () => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<string>) => {
          localStorage.setItem('access_token', 'other-tab-access');
          localStorage.setItem('refresh_token', 'other-tab-refresh');
          return callback();
        },
      },
    });

    await expect(firstValueFrom(service.refreshToken())).resolves.toBe('other-tab-access');
    http.expectNone(REFRESH_URL);
  });
});
