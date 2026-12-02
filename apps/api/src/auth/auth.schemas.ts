import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'A senha deve conter no mínimo 8 caracteres')
  .max(128, 'A senha deve conter no máximo 128 caracteres')
  .regex(/[A-Z]/, 'A senha deve conter ao menos uma letra maiúscula')
  .regex(/[a-z]/, 'A senha deve conter ao menos uma letra minúscula')
  .regex(/[0-9]/, 'A senha deve conter ao menos um número');

export const registerSchema = z.object({
  email: z.string().trim().email('E-mail inválido').max(255),
  password: strongPasswordSchema,
  fullName: z.string().trim().min(2, 'Nome completo deve ter no mínimo 2 caracteres').max(120),
  preferredCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, 'Moeda deve ter 3 letras (ex.: BRL)')
    .default('BRL'),
  timezone: z.string().trim().min(2).max(60).default('America/Sao_Paulo'),
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido'),
  password: z.string().min(1, 'Senha é obrigatória').max(128),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1, 'Refresh token é obrigatório'),
});
export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;

export const logoutSchema = z
  .object({
    refreshToken: z.string().trim().min(1).optional(),
  })
  .optional()
  .transform((val) => val ?? {});
export type LogoutDto = z.infer<typeof logoutSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('E-mail inválido'),
});
export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Token de recuperação é obrigatório'),
  newPassword: strongPasswordSchema,
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
