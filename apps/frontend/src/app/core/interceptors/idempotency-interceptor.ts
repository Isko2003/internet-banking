import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';
import { tap } from 'rxjs';

const MONEY_PATHS = [
  /^\/transfers$/,
  /^\/userTransfers$/,
  /^\/payments\/pay$/,
  /^\/accounts\/\d+\/top-up$/,
];

function isMoneyUrl(url: string): boolean {
  if (!url.startsWith(environment.apiUrl)) return false;
  const path = url.slice(environment.apiUrl.length);
  return MONEY_PATHS.some((pattern) => pattern.test(path));
}

const PENDING_KEYS = new InjectionToken<Map<string, string>>('PENDING_KEYS', {
  providedIn: 'root',
  factory: () => new Map(),
});

export const idempotencyInterceptor: HttpInterceptorFn = (req, next) => {
  const isMoneyRequest = req.method === 'POST' && isMoneyUrl(req.url);
  if (!isMoneyRequest) return next(req);

  const pendingKeys = inject(PENDING_KEYS);
  const fingerprint =
    req.url + JSON.stringify({ ...(req.body as object), otpSessionId: undefined });
  const key = pendingKeys.get(fingerprint) ?? crypto.randomUUID();
  pendingKeys.set(fingerprint, key);

  return next(req.clone({ setHeaders: { 'Idempotency-Key': key } })).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) pendingKeys.delete(fingerprint);
      },
      error: (err: HttpErrorResponse) => {
        const isUnknown = err.status === 0 || err.status === 409 || err.status >= 500;
        if (!isUnknown) pendingKeys.delete(fingerprint);
      },
    }),
  );
};
