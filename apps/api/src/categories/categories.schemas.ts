import { z } from 'zod';

export const categoryTypeSchema = z.enum(['INCOME', 'EXPENSE']);

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal (#RRGGBB)');

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Nome da categoria é obrigatório').max(60),
  type: categoryTypeSchema,
  color: hexColorSchema.optional(),
  icon: z.string().trim().min(1).max(40).optional(),
});
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Nome da categoria é obrigatório').max(60).optional(),
    color: hexColorSchema.nullable().optional(),
    icon: z.string().trim().min(1).max(40).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;

export const listCategoriesQuerySchema = z.object({
  type: categoryTypeSchema.optional(),
});
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
