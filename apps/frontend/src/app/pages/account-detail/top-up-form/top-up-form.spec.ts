import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TopUpForm } from './top-up-form';

describe('TopUpForm', () => {
  const url = `${environment.apiUrl}/accounts/3/top-up`;

  function setup() {
    TestBed.configureTestingModule({
      imports: [TopUpForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TopUpForm);
    fixture.componentRef.setInput('accountId', 3);
    fixture.componentRef.setInput('currency', 'AZN');
    const component = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    let emitted = 0;
    component.toppedUp.subscribe(() => emitted++);
    return { component, http, emitted: () => emitted };
  }

  it('sends one request and notifies the page', () => {
    const { component, http, emitted } = setup();
    component.amount.set(25.5);

    component.submit();
    component.submit();

    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ amount: 25.5 });
    request.flush({});
    expect(emitted()).toBe(1);
    expect(component.amount()).toBeNull();
  });

  it('does not send an invalid amount', () => {
    const { component, http } = setup();

    for (const amount of [null, 0, -1, 1.001, 1001]) {
      component.amount.set(amount);
      component.submit();
    }

    http.expectNone(url);
  });

  it('shows the server message', () => {
    const { component, http, emitted } = setup();
    component.amount.set(10);

    component.submit();
    http.expectOne(url).flush({ message: 'Limit' }, { status: 400, statusText: 'Bad Request' });

    expect(component.errorMessage()).toBe('Limit');
    expect(emitted()).toBe(0);
  });
});
