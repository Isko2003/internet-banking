-- Recalculate mod-97 check digits of existing IBANs
UPDATE "Account"
SET "iban" = 'AZ'
  || lpad((98 - mod(('23101135' || substr("iban", 9) || '103500')::numeric, 97))::int::text, 2, '0')
  || substr("iban", 5)
WHERE "iban" ~ '^AZ[0-9]{2}NABZ[0-9]{16}$';