import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, InjectionToken, signal, WritableSignal } from '@angular/core';
import { tap } from 'rxjs';

// The API returns demoCode only when it runs with OTP_DELIVERY=demo
export const DEMO_OTP_CODE = new InjectionToken<WritableSignal<string | null>>('DEMO_OTP_CODE', {
  providedIn: 'root',
  factory: () => signal<string | null>(null),
});

const VERIFY_PATHS = ['/otp/verify', '/auth/login/verify-2fa'];

export const demoOtpInterceptor: HttpInterceptorFn = (req, next) => {
  const demoCode = inject(DEMO_OTP_CODE);

  return next(req).pipe(
    tap((event) => {
      if (!(event instanceof HttpResponse)) return;

      const code = (event.body as { demoCode?: string } | null)?.demoCode;
      if (code) {
        demoCode.set(code);
      } else if (VERIFY_PATHS.some((path) => req.url.endsWith(path))) {
        demoCode.set(null);
      }
    }),
  );
};
