import type { CategoryType } from '@fintrack/database';

export interface DefaultCategoryDefinition {
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategoryDefinition[] = [
  // Despesas
  { name: 'Alimentação', type: 'EXPENSE', color: '#f97316', icon: 'utensils' },
  { name: 'Moradia', type: 'EXPENSE', color: '#3b82f6', icon: 'home' },
  { name: 'Transporte', type: 'EXPENSE', color: '#eab308', icon: 'car' },
  { name: 'Saúde', type: 'EXPENSE', color: '#ef4444', icon: 'heart-pulse' },
  { name: 'Educação', type: 'EXPENSE', color: '#8b5cf6', icon: 'graduation-cap' },
  { name: 'Lazer', type: 'EXPENSE', color: '#ec4899', icon: 'sparkles' },
  { name: 'Compras', type: 'EXPENSE', color: '#a855f7', icon: 'shopping-bag' },
  { name: 'Contas e serviços', type: 'EXPENSE', color: '#06b6d4', icon: 'receipt' },
  { name: 'Outros', type: 'EXPENSE', color: '#64748b', icon: 'tag' },

  // Receitas
  { name: 'Salário', type: 'INCOME', color: '#10b981', icon: 'wallet' },
  { name: 'Freelance', type: 'INCOME', color: '#6366f1', icon: 'briefcase' },
  { name: 'Investimentos', type: 'INCOME', color: '#14b8a6', icon: 'trending-up' },
  { name: 'Outros', type: 'INCOME', color: '#22c55e', icon: 'arrow-down-left' },
];
