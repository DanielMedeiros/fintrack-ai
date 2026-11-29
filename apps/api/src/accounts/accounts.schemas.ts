import { z } from 'zod';
import { signedAmountCentsSchema } from '../common/utils/money';

export const accountTypeSchema = z.enum(['CHECKING', 'SAVINGS', 'CASH', 'OTHER']);

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Nome da conta é obrigatório').max(80),
  type: accountTypeSchema,
  initialBalanceCents: signedAmountCentsSchema.default(0),
});
export type CreateAccountDto = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome da conta é obrigatório').max(80).optional(),
    type: accountTypeSchema.optional(),
    initialBalanceCents: signedAmountCentsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateAccountDto = z.infer<typeof updateAccountSchema>;
