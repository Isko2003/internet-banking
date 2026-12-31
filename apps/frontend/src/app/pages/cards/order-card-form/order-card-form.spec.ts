import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { Card } from '../../../core/models/card.model';
import { OrderCardForm } from './order-card-form';

describe('OrderCardForm', () => {
  const accountsUrl = `${environment.apiUrl}/accounts`;
  const cardsUrl = `${environment.apiUrl}/cards`;

  function setup(accounts: object[]) {
    TestBed.configureTestingModule({
      imports: [OrderCardForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const component = TestBed.createComponent(OrderCardForm).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const created: Card[] = [];
    component.created.subscribe((card) => created.push(card));
    component.open();
    http.expectOne(accountsUrl).flush(accounts);
    return { component, http, created };
  }

  it('preselects the first active account and orders once', () => {
    const { component, http, created } = setup([
      { id: 1, status: 'blocked' },
      { id: 2, status: 'active' },
    ]);

    component.submit();
    component.submit();

    const request = http.expectOne(cardsUrl);
    expect(request.request.body).toEqual({ accountId: 2, type: 'debit', paymentSystem: 'Visa' });
    request.flush({ id: 5 });
    expect(created).toEqual([{ id: 5 }]);
    expect(component.isOpen()).toBe(false);
  });

  it('cannot order without an active account', () => {
    const { component, http } = setup([{ id: 1, status: 'closed' }]);

    component.submit();

    expect(component.canSubmit()).toBe(false);
    http.expectNone(cardsUrl);
  });

  it('keeps the form open and shows the server message', () => {
    const { component, http } = setup([{ id: 2, status: 'active' }]);

    component.submit();
    http
      .expectOne(cardsUrl)
      .flush({ message: 'Limit' }, { status: 400, statusText: 'Bad Request' });

    expect(component.errorMessage()).toBe('Limit');
    expect(component.isOpen()).toBe(true);
  });
});
