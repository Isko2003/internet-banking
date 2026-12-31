import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { idempotencyInterceptor } from './idempotency-interceptor';

describe('idempotencyInterceptor', () => {
  const url = `${environment.apiUrl}/transfers`;
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([idempotencyInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  function send(status: number, body: object = { amount: 10 }): string | null {
    client.post(url, body).subscribe({ error: () => undefined });
    const request = http.expectOne(url);
    request.flush({}, { status, statusText: 'Status' });
    return request.request.headers.get('Idempotency-Key');
  }

  it('reuses the key while the outcome is unknown', () => {
    const first = send(500, { amount: 10, otpSessionId: 'a' });
    const retry = send(201, { amount: 10, otpSessionId: 'b' });

    expect(first).toBeTruthy();
    expect(retry).toBe(first);
  });

  it('uses a new key after success or rejection', () => {
    const first = send(201);
    const second = send(400);
    const third = send(201);

    expect(new Set([first, second, third]).size).toBe(3);
  });

  it('covers the demo top-up of any account', () => {
    const topUpUrl = `${environment.apiUrl}/accounts/12/top-up`;
    client.post(topUpUrl, { amount: 10 }).subscribe();

    expect(http.expectOne(topUpUrl).request.headers.has('Idempotency-Key')).toBe(true);
  });

  it('leaves other requests alone', () => {
    client.get(url).subscribe();

    expect(http.expectOne(url).request.headers.has('Idempotency-Key')).toBe(false);
  });
});
