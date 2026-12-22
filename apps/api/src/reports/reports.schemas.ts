import {
  AnnualReportQuerySchema,
  ExportCsvQuerySchema,
  MonthlyReportQuerySchema,
  PeriodComparisonQuerySchema,
  UpcomingDueQuerySchema,
} from '@fintrack/contracts';
import type { z } from 'zod';

export const monthlyReportQuerySchema = MonthlyReportQuerySchema;
export type MonthlyReportQueryDto = z.infer<typeof monthlyReportQuerySchema>;

export const annualReportQuerySchema = AnnualReportQuerySchema;
export type AnnualReportQueryDto = z.infer<typeof annualReportQuerySchema>;

export const periodComparisonQuerySchema = PeriodComparisonQuerySchema;
export type PeriodComparisonQueryDto = z.infer<typeof periodComparisonQuerySchema>;

export const upcomingDueQuerySchema = UpcomingDueQuerySchema;
export type UpcomingDueQueryDto = z.infer<typeof upcomingDueQuerySchema>;

export const exportCsvQuerySchema = ExportCsvQuerySchema;
export type ExportCsvQueryDto = z.infer<typeof exportCsvQuerySchema>;
