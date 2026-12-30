import { toCsv } from './csv';

describe('toCsv', () => {
  it('quotes cells and escapes quotes', () => {
    expect(toCsv([['a,b', 'say "hi"']])).toBe('"a,b","say ""hi"""');
  });

  it('neutralises formulas but keeps negative numbers', () => {
    expect(toCsv([['=1+1', -5]])).toBe('"\'=1+1","-5"');
  });
});
