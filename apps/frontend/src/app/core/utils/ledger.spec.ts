import { Transaction } from '../models/transaction.model';
import { reportableTransactions, sumMoney, toMonthKey, totalsByCurrency } from './ledger';

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 1,
    accountId: 1,
    type: 'expense',
    amount: 10,
    currency: 'AZN',
    category: 'mobile',
    description: 'Test',
    date: '2026-12-15T10:00:00.000Z',
    status: 'completed',
    ...overrides,
  };
}

describe('ledger utils', () => {
  it('adds money without floating point drift', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
  });

  it('keeps balances of different currencies apart', () => {
    const totals = totalsByCurrency([
      { currency: 'USD', balance: 50 },
      { currency: 'AZN', balance: 100 },
      { currency: 'AZN', balance: 1.5 },
    ]);

    expect(totals).toEqual([
      { currency: 'AZN', total: 101.5 },
      { currency: 'USD', total: 50 },
    ]);
  });

  it('ignores transfers between own accounts but keeps their fee', () => {
    const result = reportableTransactions([
      tx({ id: 1, category: 'transfer', operationId: 'own' }),
      tx({ id: 2, category: 'transfer', type: 'income', operationId: 'own' }),
      tx({ id: 3, category: 'fee', operationId: 'own' }),
      tx({ id: 4, category: 'transfer', operationId: 'to-someone-else' }),
    ]);

    expect(result.map((t) => t.id)).toEqual([3, 4]);
  });

  it('ignores transactions that did not complete', () => {
    expect(reportableTransactions([tx({ status: 'declined' })])).toEqual([]);
  });

  it('builds the month key from local time', () => {
    expect(toMonthKey(new Date(2026, 11, 1, 0, 30))).toBe('2026-12');
  });
});
