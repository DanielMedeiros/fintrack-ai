'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Clock, Scale, Wallet } from 'lucide-react';
import Link from 'next/link';
import {
  Badge,
  Card,
  EmptyState,
  ErrorAlert,
  MoneyValue,
  SectionHeader,
} from '@/components/ui/primitives';
import {
  apiFetch,
  type BudgetWithUsage,
  type Category,
  type FinancialAccount,
  type PaginatedTransactions,
  type TransactionsSummary,
} from '@/lib/api-client';
import { getCurrentMonthRange } from '@/lib/money';

export default function DashboardPage() {
  const { from, to, month, year } = getCurrentMonthRange();

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<FinancialAccount[]>('accounts'),
  });

  const summaryQuery = useQuery({
    queryKey: ['transactions', 'summary', from, to],
    queryFn: () => apiFetch<TransactionsSummary>(`transactions/summary?from=${from}&to=${to}`),
  });

  const recentTxQuery = useQuery({
    queryKey: ['transactions', 'recent'],
    queryFn: () => apiFetch<PaginatedTransactions>('transactions?page=1&pageSize=6'),
  });

  const budgetsQuery = useQuery({
    queryKey: ['budgets', month, year],
    queryFn: () => apiFetch<BudgetWithUsage[]>(`budgets?month=${month}&year=${year}`),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('categories'),
  });

  const totalBalanceCents = (accountsQuery.data ?? []).reduce(
    (acc, item) => acc + item.balanceCents,
    0,
  );
  const summary = summaryQuery.data;
  const categoryNameById = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]));

  const hasError =
    accountsQuery.isError || summaryQuery.isError || recentTxQuery.isError || budgetsQuery.isError;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Dashboard"
        description={`Resumo financeiro de ${String(month).padStart(2, '0')}/${year}`}
        action={
          <Link
            href="/transactions"
            className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Nova transação
          </Link>
        }
      />

      {hasError ? (
        <ErrorAlert message="Não foi possível carregar alguns dados do dashboard. Verifique se a API está ativa." />
      ) : null}

      {/* KPIs Principais */}
      <section
        aria-label="Indicadores financeiros"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saldo Total
            </p>
            <Wallet className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {accountsQuery.isLoading ? '...' : <MoneyValue cents={totalBalanceCents} colored />}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {(accountsQuery.data ?? []).length} conta(s) ativa(s)
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Receitas do Mês
            </p>
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {summaryQuery.isLoading ? (
              '...'
            ) : (
              <MoneyValue cents={summary?.settled.incomeCents ?? 0} />
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Previsto: <MoneyValue cents={summary?.pending.incomeCents ?? 0} />
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Despesas do Mês
            </p>
            <ArrowUpRight className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">
            {summaryQuery.isLoading ? (
              '...'
            ) : (
              <MoneyValue cents={summary?.settled.expenseCents ?? 0} />
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pendente: <MoneyValue cents={summary?.pending.expenseCents ?? 0} />
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Resultado Realizado
            </p>
            <Scale className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {summaryQuery.isLoading ? (
              '...'
            ) : (
              <MoneyValue cents={summary?.settled.resultCents ?? 0} colored />
            )}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3 w-3" aria-hidden="true" /> Regime de caixa (SETTLED)
          </p>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Últimas Transações */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Últimas transações</h2>
            <Link
              href="/transactions"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Ver todas
            </Link>
          </div>

          {recentTxQuery.isLoading ? (
            <p className="text-sm text-slate-500">Carregando lançamentos...</p>
          ) : (recentTxQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              title="Nenhuma transação registrada"
              description="Cadastre sua primeira conta e comece a registrar receitas e despesas."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentTxQuery.data?.items.map((tx) => (
                <li key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{tx.description}</p>
                    <p className="text-xs text-slate-500">
                      {tx.occurredOn} ·{' '}
                      {tx.transferGroupId
                        ? 'Transferência'
                        : (categoryNameById.get(tx.categoryId ?? '') ?? 'Sem categoria')}
                    </p>
                  </div>
                  <div className="ml-3 flex items-center gap-2">
                    <Badge tone={tx.status === 'SETTLED' ? 'success' : 'warning'}>
                      {tx.status === 'SETTLED' ? 'Realizado' : 'Pendente'}
                    </Badge>
                    <MoneyValue
                      cents={tx.type === 'INCOME' ? tx.amountCents : -tx.amountCents}
                      colored
                      className="font-semibold"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Orçamentos do Mês */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Orçamentos do mês</h2>
            <Link
              href="/budgets"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Gerenciar
            </Link>
          </div>

          {budgetsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Carregando orçamentos...</p>
          ) : (budgetsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="Nenhum orçamento definido"
              description="Crie limites mensais por categoria para acompanhar seus gastos."
            />
          ) : (
            <div className="space-y-4">
              {budgetsQuery.data?.map((budget) => {
                const width = Math.min(100, budget.usagePercent);
                const barColor =
                  budget.status === 'EXCEEDED'
                    ? 'bg-rose-600'
                    : budget.status === 'WARNING'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600';
                return (
                  <div key={budget.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        {categoryNameById.get(budget.categoryId) ?? 'Categoria'}
                      </span>
                      <span className="text-xs text-slate-600">
                        <MoneyValue cents={budget.spentCents} /> /{' '}
                        <MoneyValue cents={budget.limitAmountCents} /> ({budget.usagePercent}%)
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={budget.usagePercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                    >
                      <div className={`h-full ${barColor}`} style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
