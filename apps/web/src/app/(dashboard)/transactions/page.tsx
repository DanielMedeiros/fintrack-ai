'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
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
  downloadCsvReport,
  type FinancialAccount,
  type PaginatedTransactions,
} from '@/lib/api-client';
import { getCurrentMonthRange, parseCurrencyInputToCents, todayIsoDate } from '@/lib/money';

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const initialRange = getCurrentMonthRange();

  // Filtros
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);

  // Novo lançamento
  const [accountId, setAccountId] = useState('');
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<'SETTLED' | 'PENDING'>('SETTLED');
  const [amountInput, setAmountInput] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIsoDate());
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<FinancialAccount[]>('accounts'),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('categories'),
  });

  const queryParams = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '15' });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (filterType) params.set('type', filterType);
    if (filterStatus) params.set('status', filterStatus);
    return params.toString();
  }, [from, to, filterType, filterStatus, page]);

  const txQuery = useQuery({
    queryKey: ['transactions', queryParams],
    queryFn: () => apiFetch<PaginatedTransactions>(`transactions?${queryParams}`),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      accountId: string;
      categoryId: string;
      type: 'INCOME' | 'EXPENSE';
      status: 'SETTLED' | 'PENDING';
      amountCents: number;
      occurredOn: string;
      description: string;
    }) => apiFetch('transactions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setAmountInput('');
      setDescription('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar transação.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
    },
  });

  const filteredCategories = (categoriesQuery.data ?? []).filter((c) => c.type === type);
  const accountNameById = new Map((accountsQuery.data ?? []).map((a) => [a.id, a.name]));
  const categoryNameById = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cents = parseCurrencyInputToCents(amountInput);
    if (!accountId || !categoryId) {
      setFormError('Selecione a conta e a categoria.');
      return;
    }
    if (cents === null || cents <= 0) {
      setFormError('Informe um valor positivo válido (ex.: 89,90).');
      return;
    }
    if (!description.trim()) {
      setFormError('Informe uma descrição.');
      return;
    }
    createMutation.mutate({
      accountId,
      categoryId,
      type,
      status,
      amountCents: cents,
      occurredOn,
      description: description.trim(),
    });
  };

  const handleExportCsv = async () => {
    setExportError(null);
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (filterType) params.set('type', filterType);
      if (filterStatus) params.set('status', filterStatus);
      await downloadCsvReport(params.toString());
    } catch (err) {
      setExportError(err instanceof ApiClientError ? err.message : 'Erro ao exportar CSV.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = txQuery.data ? Math.max(1, Math.ceil(txQuery.data.total / 15)) : 1;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Transações"
        description="Registre receitas e despesas com validação de categoria e filtros por período."
        action={
          <Button variant="secondary" disabled={exporting} onClick={() => void handleExportCsv()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? 'Exportando...' : 'Exportar CSV'}
          </Button>
        }
      />

      {exportError ? <ErrorAlert message={exportError} /> : null}

      {/* Formulário de novo lançamento */}
      <Card>
        <h2 className="mb-4 text-base font-semibold text-slate-900">Novo lançamento</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? <ErrorAlert message={formError} /> : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormSelect
              label="Tipo"
              value={type}
              onChange={(e) => {
                setType(e.target.value as 'INCOME' | 'EXPENSE');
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

            <FormSelect
              label="Situação"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'SETTLED' | 'PENDING')}
            >
              <option value="SETTLED">Realizado (SETTLED)</option>
              <option value="PENDING">Pendente (PENDING)</option>
            </FormSelect>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              label="Valor (R$)"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="125,90"
              required
            />
            <FormInput
              label="Data do lançamento"
              type="date"
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
              required
            />
            <FormInput
              label="Descrição"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Supermercado, Salário"
              required
            />
          </div>

          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Registrando...' : 'Adicionar lançamento'}
          </Button>
        </form>
      </Card>

      {/* Filtros */}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormInput
            label="De"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
          <FormInput
            label="Até"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
          <FormSelect
            label="Filtrar por tipo"
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos</option>
            <option value="INCOME">Receitas</option>
            <option value="EXPENSE">Despesas</option>
          </FormSelect>
          <FormSelect
            label="Filtrar por situação"
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas</option>
            <option value="SETTLED">Realizado</option>
            <option value="PENDING">Pendente</option>
          </FormSelect>
        </div>
      </Card>

      {/* Tabela */}
      <Card>
        {txQuery.isLoading ? (
          <p className="text-sm text-slate-500">Carregando transações...</p>
        ) : (txQuery.data?.items ?? []).length === 0 ? (
          <EmptyState
            title="Nenhuma transação encontrada"
            description="Ajuste os filtros ou adicione um novo lançamento acima."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Data</th>
                  <th className="py-2 pr-4">Descrição</th>
                  <th className="py-2 pr-4">Conta</th>
                  <th className="py-2 pr-4">Categoria</th>
                  <th className="py-2 pr-4">Situação</th>
                  <th className="py-2 pr-4 text-right">Valor</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {txQuery.data?.items.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap py-3 pr-4 text-slate-600">{tx.occurredOn}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{tx.description}</td>
                    <td className="py-3 pr-4 text-slate-600">
                      {accountNameById.get(tx.accountId) ?? '—'}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {tx.transferGroupId
                        ? 'Transferência'
                        : (categoryNameById.get(tx.categoryId ?? '') ?? '—')}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={tx.status === 'SETTLED' ? 'success' : 'warning'}>
                        {tx.status === 'SETTLED' ? 'Realizado' : 'Pendente'}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right font-semibold">
                      <MoneyValue
                        cents={tx.type === 'INCOME' ? tx.amountCents : -tx.amountCents}
                        colored
                      />
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Excluir transação ${tx.description}`}
                        onClick={() => deleteMutation.mutate(tx.id)}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
              <span>
                Página {page} de {totalPages} ({txQuery.data?.total ?? 0} registros)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
