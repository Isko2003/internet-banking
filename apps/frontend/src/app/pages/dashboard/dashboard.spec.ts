import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideTestingDependencies } from '../../../testing/test-providers';
import { environment } from '../../../environments/environment';
import { SettingsService } from '../../core/services/settings.service';
import { UserSettings } from '../../core/models/user-settings.model';
import { Dashboard } from './dashboard';

const account = (id: number, name: string, balance: number, currency = 'AZN') => ({
  id,
  name,
  balance,
  currency,
  iban: `AZ00TEST000000000000000000${id}`,
  status: 'active',
});

const expense = (id: number, category: string, amount: number) => ({
  id,
  category,
  amount,
  currency: 'AZN',
  type: 'expense',
  status: 'completed',
  description: `Payment ${id}`,
  date: '2026-12-30T10:00:00.000Z',
});

describe('Dashboard', () => {
  let fixture: ComponentFixture<Dashboard>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const api = environment.apiUrl;
  const request = (path: string) => http.expectOne((r) => r.url === `${api}${path}`);
  const text = () => element.textContent!.replace(/\s+/g, ' ');

  async function respond(accounts = [account(1, 'Main', 100.1), account(2, 'Savings', 200.2)]) {
    const transactions = [expense(1, 'mobile', 15), expense(2, 'utilities', 40)];

    request('/accounts').flush(accounts);
    request('/cards').flush([]);
    request('/transactions/recent').flush(transactions);
    request('/transactions').flush({ data: transactions, totalCount: 2 });
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideTestingDependencies()],
    }).compileComponents();

    TestBed.inject(SettingsService).settings.set({ balanceHidden: false } as UserSettings);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Dashboard);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows one total per currency', async () => {
    await respond([
      account(1, 'Main', 100.1),
      account(2, 'Savings', 200.2),
      account(3, 'Dollars', 50, 'USD'),
    ]);

    expect(text()).toContain('300.30 AZN');
    expect(text()).toContain('50.00 USD');
  });

  it('lists only three accounts and links to the rest', async () => {
    await respond([1, 2, 3, 4].map((id) => account(id, `Account ${id}`, 10)));

    expect(text()).not.toContain('Account 4');
    expect(text()).toContain('View all 4 accounts');
  });

  it('orders spending by amount', async () => {
    await respond();

    const labels = fixture.componentInstance.spending().map((item) => item.category);
    expect(labels).toEqual(['utilities', 'mobile']);
  });

  it('shows an error and loads again on retry', async () => {
    request('/accounts').flush(null, { status: 500, statusText: 'Server error' });
    await fixture.whenStable();

    expect(text()).toContain('We could not load your dashboard.');
    expect(text()).not.toContain('Total balance');

    // forkJoin cancels the other requests after the first error.
    http.match((r) => !r.url.endsWith('/rates'));
    element.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    await respond();

    expect(text()).toContain('Total balance');
  });
});
