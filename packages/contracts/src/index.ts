import { z } from 'zod';

// ==========================================
// Base & Error Schemas (RFC 7807 compatible)
// ==========================================
export const ApiErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  error: z.string(),
  message: z.union([z.string(), z.array(z.string())]),
  timestamp: z.string().datetime(),
  path: z.string(),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

// ==========================================
// Money & Date Primitives
// ==========================================
export const MAX_AMOUNT_CENTS = 999_999_999;

export const AmountCentsSchema = z
  .number()
  .int('O valor deve ser um número inteiro em centavos')
  .positive('O valor deve ser maior que zero')
  .max(MAX_AMOUNT_CENTS, `O valor máximo permitido é ${MAX_AMOUNT_CENTS} centavos`);

export const SignedAmountCentsSchema = z
  .number()
  .int('O valor deve ser um número inteiro em centavos')
  .min(-MAX_AMOUNT_CENTS, `O valor mínimo permitido é -${MAX_AMOUNT_CENTS} centavos`)
  .max(MAX_AMOUNT_CENTS, `O valor máximo permitido é ${MAX_AMOUNT_CENTS} centavos`);

export const DateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year!, month! - 1, day!));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month! - 1 &&
      date.getUTCDate() === day
    );
  }, 'Data inválida no calendário');

// ==========================================
// Health & Diagnostics
// ==========================================
export const ComponentHealthStatusSchema = z.enum(['up', 'down']);
export type ComponentHealthStatus = z.infer<typeof ComponentHealthStatusSchema>;

export const HealthCheckResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  timestamp: z.string().datetime(),
  uptime: z.number(),
  version: z.string(),
  checks: z.object({
    database: z.object({
      status: ComponentHealthStatusSchema,
      latencyMs: z.number().optional(),
    }),
    redis: z.object({
      status: ComponentHealthStatusSchema,
      latencyMs: z.number().optional(),
    }),
  }),
});
export type HealthCheckResponse = z.infer<typeof HealthCheckResponseSchema>;

// ==========================================
// Auth Schemas
// ==========================================
export const RegisterRequestSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z
    .string()
    .min(8, 'A senha deve conter no mínimo 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'A senha deve conter ao menos uma letra minúscula')
    .regex(/[0-9]/, 'A senha deve conter ao menos um número'),
  fullName: z.string().min(2, 'Nome completo deve ter no mínimo 2 caracteres'),
  preferredCurrency: z.string().length(3).default('BRL'),
  timezone: z.string().default('America/Sao_Paulo'),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const TokenResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int(),
  tokenType: z.literal('Bearer'),
});
export type TokenResponse = z.infer<typeof TokenResponseSchema>;

export const RefreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token é obrigatório'),
});
export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

export const LogoutRequestSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().email('E-mail inválido'),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(1, 'Token de recuperação é obrigatório'),
  newPassword: z
    .string()
    .min(8, 'A senha deve conter no mínimo 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'A senha deve conter ao menos uma letra minúscula')
    .regex(/[0-9]/, 'A senha deve conter ao menos um número'),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const UserProfileResponseSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  preferredCurrency: z.string().length(3),
  timezone: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type UserProfileResponse = z.infer<typeof UserProfileResponseSchema>;

export const UpdateUserProfileSchema = z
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
export type UpdateUserProfileInput = z.infer<typeof UpdateUserProfileSchema>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Senha atual é obrigatória'),
  newPassword: z
    .string()
    .min(8, 'A nova senha deve conter no mínimo 8 caracteres')
    .regex(/[A-Z]/, 'A nova senha deve conter ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'A nova senha deve conter ao menos uma letra minúscula')
    .regex(/[0-9]/, 'A nova senha deve conter ao menos um número'),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

// ==========================================
// Financial Account Schemas
// ==========================================
export const AccountTypeSchema = z.enum(['CHECKING', 'SAVINGS', 'CASH', 'OTHER']);
export type AccountType = z.infer<typeof AccountTypeSchema>;

export const CreateAccountSchema = z.object({
  name: z.string().trim().min(1, 'Nome da conta é obrigatório').max(80),
  type: AccountTypeSchema,
  initialBalanceCents: SignedAmountCentsSchema.default(0),
});
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;

export const UpdateAccountSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome da conta é obrigatório').max(80).optional(),
    type: AccountTypeSchema.optional(),
    initialBalanceCents: SignedAmountCentsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateAccountInput = z.infer<typeof UpdateAccountSchema>;

// ==========================================
// Category Schemas
// ==========================================
export const CategoryTypeSchema = z.enum(['INCOME', 'EXPENSE']);
export type CategoryType = z.infer<typeof CategoryTypeSchema>;

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(1, 'Nome da categoria é obrigatório').max(60),
  type: CategoryTypeSchema,
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal (#RRGGBB)')
    .optional(),
  icon: z.string().trim().min(1).max(40).optional(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Nome da categoria é obrigatório').max(60).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal (#RRGGBB)')
      .nullable()
      .optional(),
    icon: z.string().trim().min(1).max(40).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

// ==========================================
// Transaction Schemas
// ==========================================
export const TransactionTypeSchema = z.enum(['INCOME', 'EXPENSE']);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionStatusSchema = z.enum(['PENDING', 'SETTLED']);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export const CreateTransactionSchema = z.object({
  accountId: z.string().min(1, 'Conta é obrigatória'),
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  type: TransactionTypeSchema,
  status: TransactionStatusSchema.default('SETTLED'),
  amountCents: AmountCentsSchema,
  occurredOn: DateOnlySchema,
  description: z.string().trim().min(1, 'Descrição é obrigatória').max(200),
});
export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;

export const CreateTransferSchema = z
  .object({
    sourceAccountId: z.string().min(1, 'Conta de origem é obrigatória'),
    destinationAccountId: z.string().min(1, 'Conta de destino é obrigatória'),
    amountCents: AmountCentsSchema,
    occurredOn: DateOnlySchema,
    description: z.string().trim().min(1).max(200).default('Transferência entre contas'),
  })
  .refine((data) => data.sourceAccountId !== data.destinationAccountId, {
    message: 'A conta de destino deve ser diferente da conta de origem',
    path: ['destinationAccountId'],
  });
export type CreateTransferInput = z.infer<typeof CreateTransferSchema>;

// ==========================================
// Budget Schemas
// ==========================================
export const CreateBudgetSchema = z.object({
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  limitAmountCents: AmountCentsSchema,
});
export type CreateBudgetInput = z.infer<typeof CreateBudgetSchema>;

// ==========================================
// Financial Goal Schemas
// ==========================================
export const GoalStatusSchema = z.enum(['IN_PROGRESS', 'COMPLETED', 'PAUSED']);
export type GoalStatus = z.infer<typeof GoalStatusSchema>;

export const CreateGoalSchema = z.object({
  name: z.string().trim().min(1, 'Nome da meta é obrigatório').max(120),
  targetAmountCents: AmountCentsSchema,
  currentAmountCents: z.number().int().min(0).max(MAX_AMOUNT_CENTS).default(0),
  currency: z.string().trim().toUpperCase().length(3).default('BRL'),
  deadline: DateOnlySchema.optional(),
});
export type CreateGoalInput = z.infer<typeof CreateGoalSchema>;

// ==========================================
// Recurring Transaction Schemas
// ==========================================
export const RecurrenceFrequencySchema = z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);
export type RecurrenceFrequency = z.infer<typeof RecurrenceFrequencySchema>;

export const CreateRecurringTransactionSchema = z.object({
  accountId: z.string().min(1, 'Conta é obrigatória'),
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  type: TransactionTypeSchema,
  amountCents: AmountCentsSchema,
  description: z.string().trim().min(1, 'Descrição é obrigatória').max(200),
  frequency: RecurrenceFrequencySchema,
  startDate: DateOnlySchema,
  endDate: DateOnlySchema.optional(),
});
export type CreateRecurringTransactionInput = z.infer<typeof CreateRecurringTransactionSchema>;
