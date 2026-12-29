import { ValidationPipe } from '@nestjs/common';
import { QueryTransactionDto } from './query-transaction.dto';

// main.ts-dəki pipe ilə eyni ayarlar
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const validate = (query: Record<string, string>) =>
  pipe.transform(query, { type: 'query', metatype: QueryTransactionDto });

describe('QueryTransactionDto', () => {
  it('məbləğ filtrlərini qəbul edir', async () => {
    await expect(
      validate({ minAmount: '10', maxAmount: '50.5' }),
    ).resolves.toMatchObject({ minAmount: 10, maxAmount: 50.5 });
  });

  it.each<Record<string, string>>([
    { limit: '1001' },
    { minAmount: 'abc' },
    { maxAmount: '-1' },
  ])('%o rədd edilir', async (query) => {
    await expect(validate(query)).rejects.toThrow();
  });
});
