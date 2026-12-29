const BANK_CODE = 'NABZ';
const BANK_IBAN_PATTERN = new RegExp(`^AZ\\d{2}${BANK_CODE}`);

function mod97(value: string): number {
  let remainder = 0;
  for (const char of value) {
    for (const digit of String(parseInt(char, 36))) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder;
}

export function buildIban(accountNumber: string): string {
  const checkDigits = 98 - mod97(`${BANK_CODE}${accountNumber}AZ00`);
  return `AZ${String(checkDigits).padStart(2, '0')}${BANK_CODE}${accountNumber}`;
}

export function isValidIban(iban: string): boolean {
  return mod97(iban.slice(4) + iban.slice(0, 4)) === 1;
}

export function isBankIban(iban: string): boolean {
  return BANK_IBAN_PATTERN.test(iban);
}
