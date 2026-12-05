'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Trash2 } from 'lucide-react';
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
import {
  ApiClientError,
  apiFetch,
  type Category,
  type FinancialAccount,
  type RecurringTransaction,
} from '@/lib/api-client';
import { parseCurrencyInputToCents, todayIsoDate } from '@/lib/money';

const FREQ_LABELS: Record<RecurringTransaction['frequency'], string> = {
  DAILY: 'Diária',
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
};

export default function RecurringPage() {
  const queryClient = useQueryClient();
  const [accountId, setAccountId] = useState('');
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [categoryId, setCategoryId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<RecurringTransaction['frequency']>('MONTHLY');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [formError, setFormError] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<FinancialAccount[]>('accounts'),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('categories'),
  });

  const recurringQuery = useQuery({
    queryKey: ['recurring-transactions'],
    queryFn: () => apiFetch<RecurringTransaction[]>('recurring-transactions'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      accountId: string;
      categoryId: string;
      type: 'EXPENSE' | 'INCOME';
      amountCents: number;
      description: string;
      frequency: RecurringTransaction['frequency'];
      startDate: string;
    }) => apiFetch('recurring-transactions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setAmountInput('');
      setDescription('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar recorrência.');
    },
  });

  const materializeMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`recurring-transactions/${id}/materialize`, {
        method: 'POST',
        body: JSON.stringify({ status: 'PENDING' }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`recurring-transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recurring-transactions'] });
    },
  });

  const filteredCategories = (categoriesQuery.data ?? []).filter((c) => c.type === type);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cents = parseCurrencyInputToCents(amountInput);
    if (!accountId || !categoryId) {
      setFormError('Selecione conta e categoria.');
      return;
    }
    if (cents === null || cents <= 0) {
      setFormError('Informe um valor positivo válido.');
      return;
    }
    if (!description.trim()) {
      setFormError('Informe a descrição.');
      return;
    }
    createMutation.mutate({
      accountId,
      categoryId,
      type,
      amountCents: cents,
      description: description.trim(),
      frequency,
      startDate,
    });
  };

  const items = recurringQuery.data ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Transações Recorrentes"
        description="Configure contas fixas e salários recorrentes e materialize lançamentos com um clique."
      />

      <Card>
        <h2 className="mb-4 text-base font-semibold text-slate-900">Nova recorrência</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? <ErrorAlert message={formError} /> : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormSelect
              label="Tipo"
              value={type}
              onChange={(e) => {
                setType(e.target.value as 'EXPENSE' | 'INCOME');
                setCategoryId('');
              }}
            >
              <option value="EXPENSE">Despesa</option>
              <option value="INCOME">Receita</option>
            </FormSelect>
            <FormSelect
              label="Conta"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {(accountsQuery.data ?? []).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </FormSelect>
            <FormSelect
              label="Categoria"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </FormSelect>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <FormInput
              label="Descrição"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Aluguel, Internet"
              required
            />
            <FormInput
              label="Valor (R$)"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="1.500,00"
              required
            />
            <FormSelect
              label="Frequência"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as RecurringTransaction['frequency'])}
            >
              <option value="MONTHLY">Mensal</option>
              <option value="WEEKLY">Semanal</option>
              <option value="DAILY">Diária</option>
              <option value="YEARLY">Anual</option>
            </FormSelect>
            <FormInput
              label="Data de início"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>

          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Criando...' : 'Criar recorrência'}
          </Button>
        </form>
      </Card>

      {recurringQuery.isLoading ? (
        <p className="text-sm text-slate-500">Carregando recorrências...</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhuma recorrência ativa"
          description="Cadastre suas contas fixas ou receitas periódicas acima."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-slate-900">{item.description}</h3>
                  <Badge tone="info">{FREQ_LABELS[item.frequency]}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Próxima execução: <strong>{item.nextRunDate}</strong>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <MoneyValue
                  cents={item.type === 'INCOME' ? item.amountCents : -item.amountCents}
                  colored
                  className="text-base font-bold"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={materializeMutation.isPending}
                  onClick={() => materializeMutation.mutate(item.id)}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" /> Materializar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Desativar ${item.description}`}
                  onClick={() => deleteMutation.mutate(item.id)}
                >
                  <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
