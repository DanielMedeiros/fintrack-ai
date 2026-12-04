import { z } from 'zod';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const dateOnlySchema = z
  .string()
  .regex(DATE_ONLY_REGEX, 'Data deve estar no formato YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    if (year === undefined || month === undefined || day === undefined) {
      return false;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Data inválida no calendário');

export function fromDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!));
}

export function toDateOnly(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type RecurrenceFrequencyType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export function advanceRecurrenceDate(date: Date, frequency: RecurrenceFrequencyType): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  switch (frequency) {
    case 'DAILY':
      return new Date(Date.UTC(year, month, day + 1));
    case 'WEEKLY':
      return new Date(Date.UTC(year, month, day + 7));
    case 'MONTHLY': {
      const targetMonth = month + 1;
      const lastDayOfTargetMonth = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
      return new Date(Date.UTC(year, targetMonth, Math.min(day, lastDayOfTargetMonth)));
    }
    case 'YEARLY': {
      const targetYear = year + 1;
      const lastDayOfMonth = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
      return new Date(Date.UTC(targetYear, month, Math.min(day, lastDayOfMonth)));
    }
  }
}
