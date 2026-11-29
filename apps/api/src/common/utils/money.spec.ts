import { describe, expect, it } from 'vitest';
import {
  amountCentsSchema,
  calculateBalance,
  MAX_AMOUNT_CENTS,
  signedAmountCentsSchema,
} from './money';

describe('money utilities', () => {
  describe('calculateBalance', () => {
    it('calcula saldo determinístico com saldo inicial positivo, receitas e despesas', () => {
      expect(calculateBalance(10_000, 50_000, 15_000)).toBe(45_000);
    });

    it('suporta saldo inicial negativo e resultado negativo', () => {
      expect(calculateBalance(-5_000, 2_000, 10_000)).toBe(-13_000);
    });

    it('retorna o saldo inicial quando não há movimentações', () => {
      expect(calculateBalance(0, 0, 0)).toBe(0);
    });
  });

  describe('amountCentsSchema', () => {
    it('aceita inteiros positivos até o limite máximo', () => {
      expect(amountCentsSchema.parse(1)).toBe(1);
      expect(amountCentsSchema.parse(MAX_AMOUNT_CENTS)).toBe(MAX_AMOUNT_CENTS);
    });

    it('rejeita números decimais (ponto flutuante)', () => {
      expect(amountCentsSchema.safeParse(10.5).success).toBe(false);
      expect(amountCentsSchema.safeParse(0.01).success).toBe(false);
    });

    it('rejeita zero e valores negativos', () => {
      expect(amountCentsSchema.safeParse(0).success).toBe(false);
      expect(amountCentsSchema.safeParse(-100).success).toBe(false);
    });

    it('rejeita valores acima do limite máximo', () => {
      expect(amountCentsSchema.safeParse(MAX_AMOUNT_CENTS + 1).success).toBe(false);
    });
  });

  describe('signedAmountCentsSchema', () => {
    it('aceita valores negativos, zero e positivos dentro do limite', () => {
      expect(signedAmountCentsSchema.parse(-MAX_AMOUNT_CENTS)).toBe(-MAX_AMOUNT_CENTS);
      expect(signedAmountCentsSchema.parse(0)).toBe(0);
      expect(signedAmountCentsSchema.parse(MAX_AMOUNT_CENTS)).toBe(MAX_AMOUNT_CENTS);
    });

    it('rejeita decimais e valores fora dos limites', () => {
      expect(signedAmountCentsSchema.safeParse(-10.25).success).toBe(false);
      expect(signedAmountCentsSchema.safeParse(-MAX_AMOUNT_CENTS - 1).success).toBe(false);
      expect(signedAmountCentsSchema.safeParse(MAX_AMOUNT_CENTS + 1).success).toBe(false);
    });
  });
});
