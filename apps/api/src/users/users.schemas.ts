import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Nome completo deve ter no mínimo 2 caracteres')
      .max(120)
      .optional(),
    preferredCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .length(3, 'Moeda deve ter 3 letras (ex.: BRL)')
      .optional(),
    timezone: z.string().trim().min(2).max(60).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Senha atual é obrigatória').max(128),
  newPassword: z
    .string()
    .min(8, 'A nova senha deve conter no mínimo 8 caracteres')
    .max(128)
    .regex(/[A-Z]/, 'A nova senha deve conter ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'A nova senha deve conter ao menos uma letra minúscula')
    .regex(/[0-9]/, 'A nova senha deve conter ao menos um número'),
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
