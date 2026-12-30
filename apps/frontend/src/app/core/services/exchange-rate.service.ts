import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  BehaviorSubject,
  Observable,
  catchError,
  combineLatest,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { ExchangeRateResponse } from '../models/exchange-rate.model';

@Injectable({ providedIn: 'root' })
export class ExchangeRateService {
  private http = inject(HttpClient);

  private baseCurrency$ = new BehaviorSubject<string>('AZN');

  private refreshTrigger$ = new BehaviorSubject<void>(undefined);

  /** Emits `null` when a request fails; the stream stays alive for the next one. */
  rates$: Observable<ExchangeRateResponse | null> = combineLatest([
    this.baseCurrency$,
    this.refreshTrigger$,
  ]).pipe(
    // The error is caught inside switchMap, otherwise it would end the whole stream.
    switchMap(([base]) => this.getRates(base).pipe(catchError(() => of(null)))),
    shareReplay(1),
  );

  getRates(base: string): Observable<ExchangeRateResponse> {
    return this.http.get<ExchangeRateResponse>(`${environment.apiUrl}/rates`, {
      params: { base },
    });
  }

  setBaseCurrency(currency: string) {
    this.baseCurrency$.next(currency);
  }

  refresh() {
    this.refreshTrigger$.next();
  }
}
