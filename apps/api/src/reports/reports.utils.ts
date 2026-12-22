import { toDateOnly } from '../common/utils/dates';

export const PT_BR_MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export interface UtcDateRange {
  start: Date;
  end: Date;
  from: string;
  to: string;
}

export function getPreviousMonth(month: number, year: number): { month: number; year: number } {
  if (month === 1) {
    return { month: 12, year: year - 1 };
  }
  return { month: month - 1, year };
}

export function getMonthUtcRange(month: number, year: number): UtcDateRange {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    start,
    end,
    from: toDateOnly(start),
    to: toDateOnly(end),
  };
}

export function getYearUtcRange(year: number): UtcDateRange {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  return {
    start,
    end,
    from: toDateOnly(start),
    to: toDateOnly(end),
  };
}

export function computeDeltaPercent(currentCents: number, previousCents: number): number | null {
  if (currentCents === 0 && previousCents === 0) {
    return 0;
  }
  if (previousCents === 0) {
    return null;
  }
  return Math.round(((currentCents - previousCents) / Math.abs(previousCents)) * 1000) / 10;
}

export function computeSharePercent(partCents: number, totalCents: number): number {
  if (totalCents <= 0) {
    return 0;
  }
  return Math.round((partCents / totalCents) * 1000) / 10;
}

export function computeSavingsRatePercent(
  incomeCents: number,
  expenseCents: number,
): number | null {
  if (incomeCents <= 0) {
    return null;
  }
  return Math.round(((incomeCents - expenseCents) / incomeCents) * 1000) / 10;
}
