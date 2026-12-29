import { ServiceUnavailableException } from '@nestjs/common';
import { ExchangeRatesService } from './exchange-rates.service';

const XML = `<ValCurs><ValType Type="Xarici valyutalar">
  <Valute Code="USD"><Nominal>1</Nominal><Value>1.7</Value></Valute>
  <Valute Code="EUR"><Nominal>1</Nominal><Value>1.85</Value></Valute>
  <Valute Code="GBP"><Nominal>1</Nominal><Value>2.16</Value></Valute>
  <Valute Code="TRY"><Nominal>1</Nominal><Value>0.04</Value></Valute>
  <Valute Code="RUB"><Nominal>100</Nominal><Value>2.1</Value></Valute>
</ValType></ValCurs>`;

describe('ExchangeRatesService.getTransferRate', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(new Date('2026-12-29T12:00:00.000Z'));
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const cbarUp = () =>
    fetchMock.mockImplementation(() => Promise.resolve(new Response(XML)));

  const cbarDown = () => fetchMock.mockRejectedValue(new Error('offline'));

  it('returns the CBAR exchange rate for a fresh source date', async () => {
    cbarUp();
    const service = new ExchangeRatesService();

    await expect(service.getTransferRate('USD', 'AZN')).resolves.toBeCloseTo(
      1.7,
      4,
    );
  });

  it('rejects transfers when only static fallback rates are available', async () => {
    cbarDown();
    const service = new ExchangeRatesService();

    await expect(service.getTransferRate('AZN', 'USD')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('accepts the latest published rate from a previous day', async () => {
    jest.setSystemTime(new Date('2026-12-30T12:00:00.000Z'));

    fetchMock.mockImplementation((input) => {
      const url = String(input);

      if (url.endsWith('/29.12.2026.xml')) {
        return Promise.resolve(new Response(XML));
      }

      return Promise.resolve(new Response('', { status: 404 }));
    });

    const service = new ExchangeRatesService();

    await expect(service.getTransferRate('AZN', 'USD')).resolves.toBeCloseTo(
      0.588235,
      5,
    );
  });

  it('rejects a cache older than 24 hours when CBAR is unreachable', async () => {
    cbarUp();
    const service = new ExchangeRatesService();

    await service.getTransferRate('AZN', 'USD');

    cbarDown();
    jest.advanceTimersByTime(25 * 60 * 60 * 1000);

    await expect(service.getTransferRate('AZN', 'USD')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
