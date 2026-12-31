export interface Card {
  id: number;
  userId: number;
  accountId: number;
  accountName: string;
  currency: string;
  number: string;
  type: 'debit' | 'credit' | 'virtual';
  paymentSystem: 'Visa' | 'Mastercard';
  expiry: string;
  status: 'active' | 'blocked' | 'expired' | 'pending_activation';
  holderName: string;
  balance: number;
  contactless: boolean;
  dailyLimit: number;
}

export type CreateCardPayload = Pick<Card, 'accountId' | 'type' | 'paymentSystem'>;
