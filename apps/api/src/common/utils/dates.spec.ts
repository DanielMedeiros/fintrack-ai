import { describe, expect, it } from 'vitest';
import { dateOnlySchema, fromDateOnly, toDateOnly } from './dates';

describe('dates utilities', () => {
  it('valida datas válidas no formato YYYY-MM-DD', () => {
    expect(dateOnlySchema.parse('2026-11-29')).toBe('2026-11-29');
    expect(dateOnlySchema.parse('2024-02-29')).toBe('2024-02-29'); // ano bissexto
  });

  it('rejeita formatos incorretos e datas inexistentes no calendário', () => {
    expect(dateOnlySchema.safeParse('29/11/2026').success).toBe(false);
    expect(dateOnlySchema.safeParse('2026-02-30').success).toBe(false);
    expect(dateOnlySchema.safeParse('2026-02-29').success).toBe(false); // 2026 não é bissexto
    expect(dateOnlySchema.safeParse('2026-13-01').success).toBe(false);
  });

  it('faz conversão UTC sem deslocamento de fuso horário', () => {
    const date = fromDateOnly('2026-11-29');
    expect(date.getUTCFullYear()).toBe(2026);
    expect(date.getUTCMonth()).toBe(10);
    expect(date.getUTCDate()).toBe(29);
    expect(toDateOnly(date)).toBe('2026-11-29');
  });
});
