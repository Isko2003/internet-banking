import { validateEnv } from './env.validation';

const complete = {
  DATABASE_URL: 'postgresql://localhost/db',
  JWT_SECRET: 'a',
  JWT_REFRESH_SECRET: 'b',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
};

describe('validateEnv', () => {
  it('tam konfiqurasiyanı qəbul edir', () => {
    expect(validateEnv(complete)).toEqual(complete);
  });

  it('çatışmayan dəyişənin adını bildirir', () => {
    expect(() => validateEnv({ ...complete, JWT_SECRET: '' })).toThrow(
      'JWT_SECRET',
    );
  });
});
