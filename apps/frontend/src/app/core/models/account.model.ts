export type AccountCurrency = 'AZN' | 'USD' | 'EUR';

export interface Account {
  id: number;
  userId: number;
  name: string;
  iban: string;
  balance: number;
  currency: string;
  blockedAmount: number;
  status: 'active' | 'blocked' | 'closed';
  openedDate: string;
}

export interface CreateAccountPayload {
  name: string;
  currency: AccountCurrency;
}
