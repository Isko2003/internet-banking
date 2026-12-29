// Bank günü Bakı vaxtı ilədir (UTC+4, yay vaxtı yoxdur); server UTC-də işləyə bilər.
const BANK_UTC_OFFSET = '+04:00';
const OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function startOfBankDay(now = new Date()): Date {
  const local = new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
  return new Date(`${local}T00:00:00${BANK_UTC_OFFSET}`);
}

/** `YYYY-MM-DD` verilibsə günün bütün saatlarını əhatə edən filtr qaytarır. */
export function dateRangeFilter(from?: string, to?: string) {
  const toDateOnly = to !== undefined && DATE_ONLY.test(to);
  const parse = (value: string) =>
    new Date(
      DATE_ONLY.test(value) ? `${value}T00:00:00${BANK_UTC_OFFSET}` : value,
    );

  return {
    gte: from ? parse(from) : undefined,
    lte: to && !toDateOnly ? parse(to) : undefined,
    // Növbəti günün 00:00-ından əvvəl
    lt: to && toDateOnly ? new Date(parse(to).getTime() + DAY_MS) : undefined,
  };
}
