import { z } from 'zod';
import { dateOnlySchema } from '../common/utils/dates';
import { amountCentsSchema, MAX_AMOUNT_CENTS } from '../common/utils/money';

export const goalStatusSchema = z.enum(['IN_PROGRESS', 'COMPLETED', 'PAUSED']);

export const createGoalSchema = z.object({
  name: z.string().trim().min(1, 'Nome da meta é obrigatório').max(120),
  targetAmountCents: amountCentsSchema,
  currentAmountCents: z.number().int().min(0).max(MAX_AMOUNT_CENTS).default(0),
  currency: z.string().trim().toUpperCase().length(3).default('BRL'),
  deadline: dateOnlySchema.optional(),
});
export type CreateGoalDto = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    targetAmountCents: amountCentsSchema.optional(),
    status: goalStatusSchema.optional(),
    deadline: dateOnlySchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>;

export const contributeGoalSchema = z.object({
  amountCents: amountCentsSchema,
});
export type ContributeGoalDto = z.infer<typeof contributeGoalSchema>;

export const listGoalsQuerySchema = z.object({
  status: goalStatusSchema.optional(),
});
export type ListGoalsQuery = z.infer<typeof listGoalsQuerySchema>;
