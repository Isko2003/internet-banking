import { PAYMENT_CATEGORIES } from './payment-categories';

export interface TransactionCategory {
  key: string;
  label: string;
}

export const TRANSACTION_CATEGORIES: TransactionCategory[] = [
  { key: 'transfer', label: 'Köçürmə' },
  { key: 'fee', label: 'Komissiya' },
  { key: 'top_up', label: 'Demo balans artırma' },
  ...PAYMENT_CATEGORIES.map(({ key, label }) => ({ key, label })),
];

export function categoryLabel(key: string): string {
  return TRANSACTION_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}
