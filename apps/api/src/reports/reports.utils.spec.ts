import { describe, expect, it } from 'vitest';
import {
  computeDeltaPercent,
  computeSavingsRatePercent,
  computeSharePercent,
  getMonthUtcRange,
  getPreviousMonth,
  getYearUtcRange,
} from './reports.utils';

describe('reports.utils', () => {
  it('calcula mês anterior corretamente incluindo virada de ano', () => {
    expect(getPreviousMonth(1, 2026)).toEqual({ month: 12, year: 2025 });
    expect(getPreviousMonth(12, 2026)).toEqual({ month: 11, year: 2026 });
    expect(getPreviousMonth(3, 2026)).toEqual({ month: 2, year: 2026 });
  });

  it('calcula janelas UTC mensais e anuais (incluindo bissexto)', () => {
    const febLeap = getMonthUtcRange(2, 2024);
    expect(febLeap.from).toBe('2024-02-01');
    expect(febLeap.to).toBe('2024-02-29');

    const febNormal = getMonthUtcRange(2, 2026);
    expect(febNormal.from).toBe('2026-02-01');
    expect(febNormal.to).toBe('2026-02-28');

    const year = getYearUtcRange(2026);
    expect(year.from).toBe('2026-01-01');
    expect(year.to).toBe('2026-12-31');
  });

  it('calcula variação percentual tratando base zero e negativos', () => {
    expect(computeDeltaPercent(0, 0)).toBe(0);
    expect(computeDeltaPercent(1000, 0)).toBeNull();
    expect(computeDeltaPercent(1500, 1000)).toBe(50);
    expect(computeDeltaPercent(750, 1000)).toBe(-25);
    expect(computeDeltaPercent(-500, -1000)).toBe(50);
  });

  it('calcula participação e taxa de poupança', () => {
    expect(computeSharePercent(250, 1000)).toBe(25);
    expect(computeSharePercent(250, 0)).toBe(0);
    expect(computeSavingsRatePercent(10000, 7500)).toBe(25);
    expect(computeSavingsRatePercent(0, 500)).toBeNull();
    expect(computeSavingsRatePercent(1000, 1500)).toBe(-50);
  });
});
