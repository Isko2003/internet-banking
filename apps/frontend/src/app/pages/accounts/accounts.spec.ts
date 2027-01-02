import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideTestingDependencies } from '../../../testing/test-providers';
import { environment } from '../../../environments/environment';
import { Accounts } from './accounts';

const account = (id: number, name: string, balance: number) => ({
  id,
  name,
  balance,
  currency: 'AZN',
  iban: `AZ00TEST000000000000000000${id}`,
  status: 'active',
  blockedAmount: 0,
  openedDate: '2026-12-01T10:00:00.000Z',
});

describe('Accounts', () => {
  let fixture: ComponentFixture<Accounts>;
  let element: HTMLElement;

  const text = () => element.textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Accounts],
      providers: [provideTestingDependencies()],
    }).compileComponents();

    fixture = TestBed.createComponent(Accounts);
    element = fixture.nativeElement;
    await fixture.whenStable();

    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/accounts`)
      .flush([account(1, 'Main', 100), account(2, 'Savings', 250)]);
    await fixture.whenStable();
  });

  it('hides balances until the user asks for them', async () => {
    expect(text()).not.toContain('100.00 AZN');

    const show = [...element.querySelectorAll('button')].find(
      (button) => button.textContent!.trim() === 'Show balance',
    )!;
    show.click();
    await fixture.whenStable();

    expect(text()).toContain('100.00 AZN');
    expect(text()).not.toContain('250.00 AZN');
  });

  it('filters by name', async () => {
    fixture.componentInstance.searchTerm.set('sav');
    await fixture.whenStable();

    expect(text()).toContain('Savings');
    expect(text()).not.toContain('Main');
  });

  it('says when nothing matches', async () => {
    fixture.componentInstance.searchTerm.set('unknown');
    await fixture.whenStable();

    expect(text()).toContain('No accounts match your search.');
  });
});
