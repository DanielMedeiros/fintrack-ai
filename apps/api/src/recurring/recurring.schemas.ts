import { z } from 'zod';
import { dateOnlySchema } from '../common/utils/dates';
import { amountCentsSchema } from '../common/utils/money';

export const recurrenceFrequencySchema = z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);
export const recurringTransactionTypeSchema = z.enum(['INCOME', 'EXPENSE']);
export const materializeStatusSchema = z.enum(['PENDING', 'SETTLED']);

export const createRecurringSchema = z
  .object({
    accountId: z.string().min(1, 'Conta é obrigatória'),
    categoryId: z.string().min(1, 'Categoria é obrigatória'),
    type: recurringTransactionTypeSchema,
    amountCents: amountCentsSchema,
    description: z.string().trim().min(1, 'Descrição é obrigatória').max(200),
    frequency: recurrenceFrequencySchema,
    startDate: dateOnlySchema,
    endDate: dateOnlySchema.optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: 'A data final (endDate) deve ser maior ou igual à data inicial (startDate)',
    path: ['endDate'],
  });
export type CreateRecurringDto = z.infer<typeof createRecurringSchema>;

export const updateRecurringSchema = z
  .object({
    amountCents: amountCentsSchema.optional(),
    description: z.string().trim().min(1).max(200).optional(),
    frequency: recurrenceFrequencySchema.optional(),
    endDate: dateOnlySchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateRecurringDto = z.infer<typeof updateRecurringSchema>;

export const materializeRecurringSchema = z
  .object({
    status: materializeStatusSchema.default('PENDING'),
  })
  .optional()
  .transform((val) => val ?? { status: 'PENDING' as const });
export type MaterializeRecurringDto = z.infer<typeof materializeRecurringSchema>;
