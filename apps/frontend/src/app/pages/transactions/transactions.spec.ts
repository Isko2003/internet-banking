import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Transactions } from './transactions';

const emptyPage = { data: [], totalCount: 0 };

describe('Transactions', () => {
  let component: Transactions;
  let http: HttpTestingController;

  const nextRequest = () => http.expectOne((r) => r.url.endsWith('/transactions'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    component = TestBed.createComponent(Transactions).componentInstance;
    http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/accounts')).flush([]);
  });

  it('cancels the previous request when the page changes', () => {
    const first = nextRequest();

    component.onPageChange(2);

    expect(first.cancelled).toBe(true);
    nextRequest().flush({ data: [], totalCount: 25 });
    expect(component.totalCount()).toBe(25);
    expect(component.isLoading()).toBe(false);
  });

  it('recovers after a failed request', () => {
    nextRequest().flush(null, { status: 500, statusText: 'Server Error' });
    expect(component.hasError()).toBe(true);

    component.onPageChange(2);
    nextRequest().flush(emptyPage);

    expect(component.hasError()).toBe(false);
  });
});
