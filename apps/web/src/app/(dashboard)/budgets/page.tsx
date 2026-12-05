'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  FormInput,
  FormSelect,
  MoneyValue,
  SectionHeader,
} from '@/components/ui/primitives';
import { ApiClientError, apiFetch, type BudgetWithUsage, type Category } from '@/lib/api-client';
import { getCurrentMonthRange, parseCurrencyInputToCents } from '@/lib/money';

export default function BudgetsPage() {
  const queryClient = useQueryClient();
  const current = getCurrentMonthRange();
  const [month, setMonth] = useState(current.month);
  const [year, setYear] = useState(current.year);
  const [categoryId, setCategoryId] = useState('');
  const [limitInput, setLimitInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'EXPENSE'],
    queryFn: () => apiFetch<Category[]>('categories?type=EXPENSE'),
  });

  const budgetsQuery = useQuery({
    queryKey: ['budgets', month, year],
    queryFn: () => apiFetch<BudgetWithUsage[]>(`budgets?month=${month}&year=${year}`),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      categoryId: string;
      month: number;
      year: number;
      limitAmountCents: number;
    }) => apiFetch<BudgetWithUsage>('budgets', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCategoryId('');
      setLimitInput('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar orçamento.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`budgets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cents = parseCurrencyInputToCents(limitInput);
    if (!categoryId) {
      setFormError('Selecione uma categoria de despesa.');
      return;
    }
    if (cents === null || cents <= 0) {
      setFormError('Informe um limite positivo válido.');
      return;
    }
    createMutation.mutate({ categoryId, month, year, limitAmountCents: cents });
  };

  const categoryNameById = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]));
  const budgets = budgetsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Orçamentos Mensais"
        description="Defina limites de despesa por categoria e acompanhe o consumo em tempo real."
      />

      <Card>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-5 sm:items-end">
          {formError ? (
            <div className="sm:col-span-5">
              <ErrorAlert message={formError} />
            </div>
          ) : null}
          <FormSelect
            label="Categoria (Despesa)"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="sm:col-span-2"
          >
            <option value="">Selecione...</option>
            {(categoriesQuery.data ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </FormSelect>
          <FormInput
            label="Mês"
            type="number"
            min={1}
            max={12}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          />
          <FormInput
            label="Ano"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
          <FormInput
            label="Limite (R$)"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            placeholder="800,00"
          />
          <div className="sm:col-span-5">
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Salvando...' : 'Criar orçamento'}
            </Button>
          </div>
        </form>
      </Card>

      {budgetsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Carregando orçamentos...</p>
      ) : budgets.length === 0 ? (
        <EmptyState
          title={`Nenhum orçamento para ${String(month).padStart(2, '0')}/${year}`}
          description="Defina limites por categoria acima para acompanhar seus gastos."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {budgets.map((budget) => {
            const tone =
              budget.status === 'EXCEEDED'
                ? 'danger'
                : budget.status === 'WARNING'
                  ? 'warning'
                  : 'success';
            const label =
              budget.status === 'EXCEEDED'
                ? 'Excedido'
                : budget.status === 'WARNING'
                  ? 'Atenção'
                  : 'Dentro do limite';
            const barColor =
              budget.status === 'EXCEEDED'
                ? 'bg-rose-600'
                : budget.status === 'WARNING'
                  ? 'bg-amber-500'
                  : 'bg-emerald-600';

            return (
              <Card key={budget.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">
                      {categoryNameById.get(budget.categoryId) ?? 'Categoria'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {String(budget.month).padStart(2, '0')}/{budget.year}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={tone}>{label}</Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Excluir orçamento"
                      onClick={() => deleteMutation.mutate(budget.id)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={budget.usagePercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={`h-full ${barColor}`}
                    style={{ width: `${Math.min(100, budget.usagePercent)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Gasto: <MoneyValue cents={budget.spentCents} className="font-semibold" /> de{' '}
                    <MoneyValue cents={budget.limitAmountCents} />
                  </span>
                  <span>
                    Restante:{' '}
                    <MoneyValue cents={budget.remainingCents} colored className="font-semibold" />
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
