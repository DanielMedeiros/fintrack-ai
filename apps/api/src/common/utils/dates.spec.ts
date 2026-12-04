import { describe, expect, it } from 'vitest';
import { advanceRecurrenceDate, dateOnlySchema, fromDateOnly, toDateOnly } from './dates';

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

  it('avança datas de recorrência preservando fim de mês e anos bissextos', () => {
    expect(toDateOnly(advanceRecurrenceDate(fromDateOnly('2026-01-31'), 'DAILY'))).toBe(
      '2026-02-01',
    );
    expect(toDateOnly(advanceRecurrenceDate(fromDateOnly('2026-01-31'), 'WEEKLY'))).toBe(
      '2026-02-07',
    );
    expect(toDateOnly(advanceRecurrenceDate(fromDateOnly('2026-01-31'), 'MONTHLY'))).toBe(
      '2026-02-28',
    );
    expect(toDateOnly(advanceRecurrenceDate(fromDateOnly('2024-01-31'), 'MONTHLY'))).toBe(
      '2024-02-29',
    );
    expect(toDateOnly(advanceRecurrenceDate(fromDateOnly('2024-02-29'), 'YEARLY'))).toBe(
      '2025-02-28',
    );
  });
});
