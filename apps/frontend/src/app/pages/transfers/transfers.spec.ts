import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Account } from '../../core/models/account.model';
import { Transfers } from './transfers';

function account(id: number, currency: string): Account {
  return {
    id,
    userId: 1,
    name: `Account ${id}`,
    iban: 'AZ00TEST',
    balance: 1000,
    currency,
    blockedAmount: 0,
    status: 'active',
    openedDate: '2026-01-01',
  };
}

describe('Transfers', () => {
  let component: Transfers;
  let http: HttpTestingController;

  const rateRequest = (base: string) =>
    http.expectOne((r) => r.url.endsWith('/rates') && r.params.get('base') === base);

  async function selectAccounts(debitAccountId: number, creditAccountId: number) {
    component.transferForm.patchValue({ debitAccountId, creditAccountId, amount: 100 });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Transfers],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    component = TestBed.createComponent(Transfers).componentInstance;
    http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url.endsWith('/accounts'))
      .flush([account(1, 'AZN'), account(2, 'USD'), account(3, 'EUR')]);
  });

  it('cancels the rate request of a pair that is no longer selected', async () => {
    await selectAccounts(1, 2);
    const usd = rateRequest('AZN');

    await selectAccounts(1, 3);

    expect(usd.cancelled).toBe(true);
    rateRequest('AZN').flush({ base: 'AZN', rates: { USD: 0.59, EUR: 0.5 }, asOf: null });
    expect(component.exchangeRate()).toBe(0.5);
  });

  it('shows no converted amount until a rate is available', async () => {
    await selectAccounts(1, 2);

    rateRequest('AZN').flush(null, { status: 500, statusText: 'Server Error' });

    expect(component.rateFailed()).toBe(true);
    expect(component.finalAmount()).toBeNull();
    expect(component.rateMissing()).toBe(true);
  });
});
