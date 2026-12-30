import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ExchangeRateResponse } from '../models/exchange-rate.model';
import { ExchangeRateService } from './exchange-rate.service';

describe('ExchangeRateService', () => {
  it('keeps the rates stream alive after a failed request', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(ExchangeRateService);
    const http = TestBed.inject(HttpTestingController);
    const request = () => http.expectOne((r) => r.url.endsWith('/rates'));
    const received: (ExchangeRateResponse | null)[] = [];
    const rates = { base: 'AZN', rates: { USD: 0.59 }, asOf: null };

    service.rates$.subscribe((value) => received.push(value));
    request().flush(null, { status: 500, statusText: 'Server Error' });
    service.refresh();
    request().flush(rates);

    expect(received).toEqual([null, rates]);
  });
});
