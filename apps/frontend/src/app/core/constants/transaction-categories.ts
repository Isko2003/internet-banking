import { PAYMENT_CATEGORIES } from './payment-categories';

export interface TransactionCategory {
  key: string;
  label: string;
}

// Keys must match the categories written by the backend.
export const TRANSACTION_CATEGORIES: TransactionCategory[] = [
  { key: 'transfer', label: 'Köçürmə' },
  { key: 'fee', label: 'Komissiya' },
  ...PAYMENT_CATEGORIES.map(({ key, label }) => ({ key, label })),
];

export function categoryLabel(key: string): string {
  return TRANSACTION_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}
