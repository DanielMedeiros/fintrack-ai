import { z } from 'zod';
import { amountCentsSchema } from '../common/utils/money';

export const createBudgetSchema = z.object({
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  limitAmountCents: amountCentsSchema,
});
export type CreateBudgetDto = z.infer<typeof createBudgetSchema>;

export const updateBudgetSchema = z.object({
  limitAmountCents: amountCentsSchema,
});
export type UpdateBudgetDto = z.infer<typeof updateBudgetSchema>;

export const listBudgetsQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;
