import { z } from 'zod';

export const MAX_AMOUNT_CENTS = 999_999_999;

export const amountCentsSchema = z
  .number()
  .int('O valor deve ser um número inteiro em centavos')
  .positive('O valor deve ser maior que zero')
  .max(MAX_AMOUNT_CENTS, `O valor máximo permitido é ${MAX_AMOUNT_CENTS} centavos`);

export const signedAmountCentsSchema = z
  .number()
  .int('O valor deve ser um número inteiro em centavos')
  .min(-MAX_AMOUNT_CENTS, `O valor mínimo permitido é -${MAX_AMOUNT_CENTS} centavos`)
  .max(MAX_AMOUNT_CENTS, `O valor máximo permitido é ${MAX_AMOUNT_CENTS} centavos`);

export function calculateBalance(
  initialBalanceCents: number,
  settledIncomeCents: number,
  settledExpenseCents: number,
): number {
  return initialBalanceCents + settledIncomeCents - settledExpenseCents;
}
