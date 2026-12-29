import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';

export interface TransferPayload {
  debitAccountId: number;
  recipientType: 'card' | 'iban';
  recipientIdentifier: string;
  amount: number;
}

// Binds a one-time code to the money movement the user is confirming
export function transferPayloadHash(transfer: TransferPayload): string {
  const canonical = JSON.stringify([
    transfer.debitAccountId,
    transfer.recipientType,
    transfer.recipientIdentifier.replace(/\s/g, '').toUpperCase(),
    new Prisma.Decimal(transfer.amount).toFixed(2),
  ]);
  return createHash('sha256').update(canonical).digest('hex');
}
