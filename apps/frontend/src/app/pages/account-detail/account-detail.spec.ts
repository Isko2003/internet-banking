import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideTestingDependencies } from '../../../testing/test-providers';
import { environment } from '../../../environments/environment';
import { AccountDetail } from './account-detail';

const account = {
  id: 1,
  name: 'Main',
  balance: 100,
  currency: 'AZN',
  iban: 'AZ00TEST0000000000000000001',
  status: 'blocked',
  blockedAmount: 5,
  openedDate: '2026-12-01T10:00:00.000Z',
};

describe('AccountDetail', () => {
  let fixture: ComponentFixture<AccountDetail>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const api = environment.apiUrl;
  const text = () => element.textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountDetail],
      providers: [provideTestingDependencies()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AccountDetail);
    fixture.componentRef.setInput('id', '1');
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows the account and hides the top-up form when it is not active', async () => {
    http.expectOne(`${api}/accounts/1`).flush(account);
    http.expectOne((r) => r.url === `${api}/transactions`).flush({ data: [], totalCount: 0 });
    await fixture.whenStable();

    expect(text()).toContain('Blocked amount 5.00 AZN');
    expect(text()).toContain('No transactions yet.');
    expect(element.querySelector('app-top-up-form')).toBeNull();
  });

  it('shows an error when the account cannot be loaded', async () => {
    http.expectOne(`${api}/accounts/1`).flush(null, { status: 404, statusText: 'Not found' });
    await fixture.whenStable();

    expect(text()).toContain('We could not load this account.');
  });
});
