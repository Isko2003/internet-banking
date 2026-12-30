import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { Account } from '../../../core/models/account.model';
import { OpenAccountForm } from './open-account-form';

describe('OpenAccountForm', () => {
  const url = `${environment.apiUrl}/accounts`;

  function setup() {
    TestBed.configureTestingModule({
      imports: [OpenAccountForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const component = TestBed.createComponent(OpenAccountForm).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const created: Account[] = [];
    component.created.subscribe((account) => created.push(account));
    component.open();
    return { component, http, created };
  }

  it('sends a trimmed name once and emits the new account', () => {
    const { component, http, created } = setup();
    component.name.set('  Savings  ');
    component.currency.set('EUR');

    component.submit();
    component.submit();

    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ name: 'Savings', currency: 'EUR' });
    request.flush({ id: 9 });
    expect(created).toEqual([{ id: 9 }]);
    expect(component.isOpen()).toBe(false);
  });

  it('does not send a blank name', () => {
    const { component, http } = setup();
    component.name.set('   ');

    component.submit();

    http.expectNone(url);
  });

  it('keeps the form open and shows the server message', () => {
    const { component, http, created } = setup();
    component.name.set('Savings');

    component.submit();
    http.expectOne(url).flush({ message: 'Limit' }, { status: 400, statusText: 'Bad Request' });

    expect(component.errorMessage()).toBe('Limit');
    expect(component.isOpen()).toBe(true);
    expect(created).toEqual([]);
  });
});
