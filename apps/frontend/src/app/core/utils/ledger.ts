import { Transaction } from '../models/transaction.model';

export interface CurrencyTotal {
  currency: string;
  total: number;
}

export const DEFAULT_CURRENCY = 'AZN';

/** Adds money in integer cents to avoid floating point drift. */
export function sumMoney(amounts: number[]): number {
  return amounts.reduce((cents, amount) => cents + Math.round(amount * 100), 0) / 100;
}

/** One total per currency; different currencies are never added together. */
export function totalsByCurrency(items: { currency: string; balance: number }[]): CurrencyTotal[] {
  const currencies = [...new Set([DEFAULT_CURRENCY, ...items.map((i) => i.currency)])];

  return currencies.map((currency) => ({
    currency,
    total: sumMoney(items.filter((i) => i.currency === currency).map((i) => i.balance)),
  }));
}

/**
 * Transactions that count as real income or spending: completed ones, without
 * movements between the user's own accounts (both sides share an operationId).
 */
export function reportableTransactions(transactions: Transaction[]): Transaction[] {
  const transferIds = (type: Transaction['type']) =>
    new Set(
      transactions
        .filter((t) => t.category === 'transfer' && t.type === type && t.operationId)
        .map((t) => t.operationId),
    );
  const incoming = transferIds('income');
  const internal = new Set([...transferIds('expense')].filter((id) => incoming.has(id)));

  return transactions.filter(
    (t) => t.status === 'completed' && !(t.category === 'transfer' && internal.has(t.operationId)),
  );
}

/** `YYYY-MM` in the user's local time, not UTC. */
export function toMonthKey(value: string | Date): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
