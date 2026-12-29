const REQUIRED_VARS = [
  'DATABASE_URL',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'JWT_EXPIRES_IN',
  'JWT_REFRESH_EXPIRES_IN',
] as const;

// Tətbiq səhv konfiqurasiya ilə işə düşməsin: çatışmayanları startda bildir.
// Xəta mesajında yalnız adlar yazılır, dəyərlər heç vaxt.
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const missing = REQUIRED_VARS.filter((name) => {
    const value = config[name];
    return typeof value !== 'string' || value.trim() === '';
  });

  if (missing.length > 0) {
    throw new Error(`Çatışmayan env dəyişənləri: ${missing.join(', ')}`);
  }

  return config;
}
