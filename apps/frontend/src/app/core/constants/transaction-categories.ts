import { PAYMENT_CATEGORIES } from './payment-categories';

export interface TransactionCategory {
  key: string;
  label: string;
}

export const TRANSACTION_CATEGORIES: TransactionCategory[] = [
  { key: 'transfer', label: 'Transfer' },
  { key: 'fee', label: 'Fee' },
  { key: 'top_up', label: 'Demo top-up' },
  ...PAYMENT_CATEGORIES.map(({ key, label }) => ({ key, label })),
];

export function categoryLabel(key: string): string {
  return TRANSACTION_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}
