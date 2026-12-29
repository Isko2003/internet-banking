import { dateRangeFilter, startOfBankDay } from './bank-time';

describe('bank-time', () => {
  it('bank günü Bakı gecəyarısından başlayır', () => {
    // 29 dekabr 01:00 Bakı = 28 dekabr 21:00 UTC
    const start = startOfBankDay(new Date('2026-12-28T21:00:00Z'));
    expect(start.toISOString()).toBe('2026-12-28T20:00:00.000Z');
  });

  it('dateTo seçilən günün hamısını əhatə edir', () => {
    const range = dateRangeFilter('2026-12-01', '2026-12-29');
    expect(range.gte?.toISOString()).toBe('2026-11-30T20:00:00.000Z');
    expect(range.lt?.toISOString()).toBe('2026-12-29T20:00:00.000Z');
    expect(range.lte).toBeUndefined();
  });
});
