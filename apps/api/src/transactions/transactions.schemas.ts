import { z } from 'zod';
import { dateOnlySchema } from '../common/utils/dates';
import { amountCentsSchema } from '../common/utils/money';

export const transactionTypeSchema = z.enum(['INCOME', 'EXPENSE']);
export const transactionStatusSchema = z.enum(['PENDING', 'SETTLED']);

export const createTransactionSchema = z.object({
  accountId: z.string().min(1, 'Conta é obrigatória'),
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  type: transactionTypeSchema,
  status: transactionStatusSchema.default('SETTLED'),
  amountCents: amountCentsSchema,
  occurredOn: dateOnlySchema,
  description: z.string().trim().min(1, 'Descrição é obrigatória').max(200),
});
export type CreateTransactionDto = z.infer<typeof createTransactionSchema>;

export const createTransferSchema = z
  .object({
    sourceAccountId: z.string().min(1, 'Conta de origem é obrigatória'),
    destinationAccountId: z.string().min(1, 'Conta de destino é obrigatória'),
    amountCents: amountCentsSchema,
    occurredOn: dateOnlySchema,
    description: z.string().trim().min(1).max(200).default('Transferência entre contas'),
  })
  .refine((data) => data.sourceAccountId !== data.destinationAccountId, {
    message: 'A conta de destino deve ser diferente da conta de origem',
    path: ['destinationAccountId'],
  });
export type CreateTransferDto = z.infer<typeof createTransferSchema>;

export const updateTransactionSchema = z
  .object({
    accountId: z.string().min(1).optional(),
    categoryId: z.string().min(1).optional(),
    type: transactionTypeSchema.optional(),
    status: transactionStatusSchema.optional(),
    amountCents: amountCentsSchema.optional(),
    occurredOn: dateOnlySchema.optional(),
    description: z.string().trim().min(1).max(200).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateTransactionDto = z.infer<typeof updateTransactionSchema>;

const baseFilterFields = {
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  type: transactionTypeSchema.optional(),
  status: transactionStatusSchema.optional(),
};

export const summaryQuerySchema = z
  .object(baseFilterFields)
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'A data inicial (from) deve ser menor ou igual à data final (to)',
    path: ['from'],
  });
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;

export const listTransactionsQuerySchema = z
  .object({
    ...baseFilterFields,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'A data inicial (from) deve ser menor ou igual à data final (to)',
    path: ['from'],
  });
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
