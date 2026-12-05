import { describe, expect, it } from 'vitest';
import { formatCents, parseCurrencyInputToCents } from './money';

describe('frontend money utilities', () => {
  it('converte valores em formato brasileiro e decimal sem erro de ponto flutuante', () => {
    expect(parseCurrencyInputToCents('19,99')).toBe(1999);
    expect(parseCurrencyInputToCents('1.250,50')).toBe(125050);
    expect(parseCurrencyInputToCents('1250.50')).toBe(125050);
    expect(parseCurrencyInputToCents('100')).toBe(10000);
    expect(parseCurrencyInputToCents('R$ 50,05')).toBe(5005);
    expect(parseCurrencyInputToCents('-45,90')).toBe(-4590);
    expect(parseCurrencyInputToCents('1.000')).toBe(100000);
  });

  it('retorna null para entradas inválidas', () => {
    expect(parseCurrencyInputToCents('')).toBeNull();
    expect(parseCurrencyInputToCents('abc')).toBeNull();
    expect(parseCurrencyInputToCents('10,123')).toBeNull();
  });

  it('formata centavos em BRL corretamente', () => {
    expect(formatCents(125050)).toContain('1.250,50');
    expect(formatCents(-4590)).toContain('45,90');
  });
});
