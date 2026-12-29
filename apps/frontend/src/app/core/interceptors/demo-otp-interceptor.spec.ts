import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DEMO_OTP_CODE, demoOtpInterceptor } from './demo-otp-interceptor';

describe('demoOtpInterceptor', () => {
  it('shows the demo code until it has been verified', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([demoOtpInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const client = TestBed.inject(HttpClient);
    const http = TestBed.inject(HttpTestingController);
    const demoCode = TestBed.inject(DEMO_OTP_CODE);

    client.post('/api/otp/send', {}).subscribe();
    http.expectOne('/api/otp/send').flush({ sessionId: 's', demoCode: '123456' });
    expect(demoCode()).toBe('123456');

    client.post('/api/otp/verify', {}).subscribe();
    http.expectOne('/api/otp/verify').flush({ message: 'ok' });
    expect(demoCode()).toBeNull();
  });
});
