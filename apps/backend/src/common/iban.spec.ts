import { buildIban, isBankIban, isValidIban } from './iban';

describe('iban', () => {
  it('builds IBANs that pass the mod-97 check', () => {
    for (let i = 0; i < 200; i++) {
      const iban = buildIban(String(i).padStart(16, '0'));

      expect(iban).toHaveLength(24);
      expect(isBankIban(iban)).toBe(true);
      expect(isValidIban(iban)).toBe(true);
    }
  });

  it('rejects an IBAN with a changed digit', () => {
    const iban = buildIban('1234567890123456');

    expect(isValidIban(`${iban.slice(0, -1)}7`)).toBe(false);
  });
});
