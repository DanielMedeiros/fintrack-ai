'use client';

import { useQuery } from '@tanstack/react-query';
import { Calendar, Download, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import {
  CategoryBreakdownList,
  DeltaBadge,
  MonthlyEvolutionChart,
} from '@/components/reports/reports-charts';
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
  type AnnualReportResponse,
  downloadCsvReport,
  type MonthlyReportResponse,
  type PeriodComparisonResponse,
} from '@/lib/api-client';
import { getCurrentMonthRange } from '@/lib/money';

type ReportTab = 'monthly' | 'annual' | 'comparison';

const MONTH_OPTIONS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
] as const;

function monthRange(year: number, month: number): { from: string; to: string } {
  const lastDay = new Date(year, month, 0).getDate();
  const m = String(month).padStart(2, '0');
  return {
    from: `${year}-${m}-01`,
    to: `${year}-${m}-${String(lastDay).padStart(2, '0')}`,
  };
}

function getPreviousMonthYear(year: number, month: number): { year: number; month: number } {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

function getQuarterRange(year: number, quarter: number): { from: string; to: string } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  return {
    from: monthRange(year, startMonth).from,
    to: monthRange(year, endMonth).to,
  };
}

export default function ReportsPage() {
  const current = getCurrentMonthRange();
  const prevMonthInfo = getPreviousMonthYear(current.year, current.month);
  const prevRange = monthRange(prevMonthInfo.year, prevMonthInfo.month);

  const [activeTab, setActiveTab] = useState<ReportTab>('monthly');
  const [month, setMonth] = useState(current.month);
  const [year, setYear] = useState(current.year);
  const [annualYear, setAnnualYear] = useState(current.year);

  const [fromA, setFromA] = useState(current.from);
  const [toA, setToA] = useState(current.to);
  const [fromB, setFromB] = useState(prevRange.from);
  const [toB, setToB] = useState(prevRange.to);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const monthlyQuery = useQuery({
    queryKey: ['reports', 'monthly', month, year],
    queryFn: () => apiFetch<MonthlyReportResponse>(`reports/monthly?month=${month}&year=${year}`),
    enabled: activeTab === 'monthly',
  });

  const annualQuery = useQuery({
    queryKey: ['reports', 'annual', annualYear],
    queryFn: () => apiFetch<AnnualReportResponse>(`reports/annual?year=${annualYear}`),
    enabled: activeTab === 'annual',
  });

  const invalidComparisonRange = fromA > toA || fromB > toB;
  const comparisonQuery = useQuery({
    queryKey: ['reports', 'comparison', fromA, toA, fromB, toB],
    queryFn: () =>
      apiFetch<PeriodComparisonResponse>(
        `reports/comparison?fromA=${fromA}&toA=${toA}&fromB=${fromB}&toB=${toB}`,
      ),
    enabled: activeTab === 'comparison' && !invalidComparisonRange,
  });

  const handleExportCsv = async (params: URLSearchParams, fallbackName: string) => {
    setExportError(null);
    setExporting(true);
    try {
      await downloadCsvReport(params.toString(), fallbackName);
    } catch (err) {
      setExportError(
        err instanceof ApiClientError ? err.message : 'Erro ao exportar relatório CSV.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportCurrentContext = () => {
    if (activeTab === 'monthly') {
      const range = monthRange(year, month);
      const params = new URLSearchParams({ from: range.from, to: range.to });
      void handleExportCsv(params, `fintrack-${year}-${String(month).padStart(2, '0')}.csv`);
      return;
    }
    if (activeTab === 'annual') {
      const params = new URLSearchParams({
        from: `${annualYear}-01-01`,
        to: `${annualYear}-12-31`,
      });
      void handleExportCsv(params, `fintrack-${annualYear}.csv`);
      return;
    }
    const params = new URLSearchParams({ from: fromA, to: toA });
    void handleExportCsv(params, `fintrack-periodo-${fromA}-a-${toA}.csv`);
  };

  const applyCurrentVsPreviousMonth = () => {
    setFromA(current.from);
    setToA(current.to);
    setFromB(prevRange.from);
    setToB(prevRange.to);
  };

  const applyCurrentVsPreviousQuarter = () => {
    const q = Math.floor((current.month - 1) / 3) + 1;
    const prevQYear = q === 1 ? current.year - 1 : current.year;
    const prevQ = q === 1 ? 4 : q - 1;
    const curQRange = getQuarterRange(current.year, q);
    const oldQRange = getQuarterRange(prevQYear, prevQ);
    setFromA(curQRange.from);
    setToA(curQRange.to);
    setFromB(oldQRange.from);
    setToB(oldQRange.to);
  };

  const tabs: Array<{ id: ReportTab; label: string }> = [
    { id: 'monthly', label: 'Relatório Mensal' },
    { id: 'annual', label: 'Relatório Anual' },
    { id: 'comparison', label: 'Comparar Períodos' },
  ];

  const monthly = monthlyQuery.data;
  const annual = annualQuery.data;
  const comparison = comparisonQuery.data;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relatórios & Analytics"
        description="Analise sua evolução financeira, distribuição por categoria e compare períodos."
        action={
          <Button variant="secondary" disabled={exporting} onClick={handleExportCurrentContext}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? 'Exportando...' : 'Exportar CSV'}
          </Button>
        }
      />

      {exportError ? <ErrorAlert message={exportError} /> : null}

      {/* Abas */}
      <div
        role="tablist"
        aria-label="Tipos de relatório"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                selected
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Aba Mensal */}
      {activeTab === 'monthly' ? (
        <div role="tabpanel" className="space-y-6">
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormSelect
                  label="Mês"
                  id="report-month"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                >
                  {MONTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </FormSelect>
                <FormInput
                  label="Ano"
                  id="report-year"
                  type="number"
                  min={2000}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value) || current.year)}
                />
              </div>
              <Button variant="secondary" disabled={exporting} onClick={handleExportCurrentContext}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Exportar CSV do mês
              </Button>
            </div>
          </Card>

          {monthlyQuery.isError ? (
            <ErrorAlert message="Não foi possível carregar o relatório mensal." />
          ) : monthlyQuery.isLoading || !monthly ? (
            <p className="text-sm text-slate-500">Carregando relatório mensal...</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Receitas
                    </p>
                    <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-emerald-700">
                    <MoneyValue cents={monthly.settled.incomeCents} />
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <DeltaBadge percent={monthly.comparison.incomeDeltaPercent} />
                    <span className="text-xs text-slate-500">vs mês anterior</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Despesas
                    </p>
                    <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-rose-700">
                    <MoneyValue cents={monthly.settled.expenseCents} />
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <DeltaBadge percent={monthly.comparison.expenseDeltaPercent} invertSentiment />
                    <span className="text-xs text-slate-500">vs mês anterior</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Resultado
                    </p>
                    <Scale className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold">
                    <MoneyValue cents={monthly.settled.resultCents} colored />
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <DeltaBadge percent={monthly.comparison.resultDeltaPercent} />
                    <span className="text-xs text-slate-500">vs mês anterior</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Taxa de Poupança
                    </p>
                    <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                    {monthly.settled.savingsRatePercent === null
                      ? '—'
                      : `${monthly.settled.savingsRatePercent.toLocaleString('pt-BR', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}%`}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Orçamentos: {monthly.budgetSummary.okCount} OK ·{' '}
                    {monthly.budgetSummary.warningCount} atenção ·{' '}
                    {monthly.budgetSummary.exceededCount} excedidos
                  </p>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Despesas por categoria</h2>
                  <CategoryBreakdownList
                    items={monthly.expensesByCategory}
                    tone="expense"
                    emptyTitle="Nenhuma despesa realizada neste mês"
                  />
                </Card>

                <Card className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Receitas por categoria</h2>
                  <CategoryBreakdownList
                    items={monthly.incomesByCategory}
                    tone="income"
                    emptyTitle="Nenhuma receita realizada neste mês"
                  />
                </Card>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* Aba Anual */}
      {activeTab === 'annual' ? (
        <div role="tabpanel" className="space-y-6">
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-[180px]">
                <FormInput
                  label="Ano"
                  id="annual-year"
                  type="number"
                  min={2000}
                  max={2100}
                  value={annualYear}
                  onChange={(e) => setAnnualYear(Number(e.target.value) || current.year)}
                />
              </div>
              <Button variant="secondary" disabled={exporting} onClick={handleExportCurrentContext}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Exportar CSV do ano
              </Button>
            </div>
          </Card>

          {annualQuery.isError ? (
            <ErrorAlert message="Não foi possível carregar o relatório anual." />
          ) : annualQuery.isLoading || !annual ? (
            <p className="text-sm text-slate-500">Carregando relatório anual...</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Receitas do Ano
                  </p>
                  <p className="mt-2 text-2xl font-bold text-emerald-700">
                    <MoneyValue cents={annual.totals.incomeCents} />
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Média mensal: <MoneyValue cents={annual.totals.averageMonthlyIncomeCents} />
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Despesas do Ano
                  </p>
                  <p className="mt-2 text-2xl font-bold text-rose-700">
                    <MoneyValue cents={annual.totals.expenseCents} />
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Média mensal: <MoneyValue cents={annual.totals.averageMonthlyExpenseCents} />
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Resultado Acumulado
                  </p>
                  <p className="mt-2 text-2xl font-bold">
                    <MoneyValue cents={annual.totals.resultCents} colored />
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Taxa de poupança:{' '}
                    {annual.totals.savingsRatePercent === null
                      ? '—'
                      : `${annual.totals.savingsRatePercent.toLocaleString('pt-BR', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}%`}
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Destaques do Ano
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-slate-700">
                    <p>
                      Melhor: <strong>{annual.bestMonth ? annual.bestMonth.label : '—'}</strong>{' '}
                      {annual.bestMonth ? (
                        <MoneyValue cents={annual.bestMonth.resultCents} colored />
                      ) : null}
                    </p>
                    <p>
                      Pior: <strong>{annual.worstMonth ? annual.worstMonth.label : '—'}</strong>{' '}
                      {annual.worstMonth ? (
                        <MoneyValue cents={annual.worstMonth.resultCents} colored />
                      ) : null}
                    </p>
                  </div>
                </Card>
              </div>

              <Card className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Evolução Mensal ({annual.year})
                </h2>
                <MonthlyEvolutionChart months={annual.months} />
              </Card>

              <Card className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">Detalhamento mês a mês</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Mês</th>
                        <th className="py-2 pr-4 text-right">Receitas</th>
                        <th className="py-2 pr-4 text-right">Despesas</th>
                        <th className="py-2 pr-4 text-right">Resultado</th>
                        <th className="py-2 text-right">Poupança</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {annual.months.map((m) => (
                        <tr key={m.month}>
                          <td className="py-2.5 pr-4 font-medium text-slate-900">{m.label}</td>
                          <td className="py-2.5 pr-4 text-right text-emerald-700">
                            <MoneyValue cents={m.incomeCents} />
                          </td>
                          <td className="py-2.5 pr-4 text-right text-rose-700">
                            <MoneyValue cents={m.expenseCents} />
                          </td>
                          <td className="py-2.5 pr-4 text-right font-semibold">
                            <MoneyValue cents={m.resultCents} colored />
                          </td>
                          <td className="py-2.5 text-right tabular-nums text-slate-600">
                            {m.savingsRatePercent === null
                              ? '—'
                              : `${m.savingsRatePercent.toLocaleString('pt-BR', {
                                  minimumFractionDigits: 1,
                                  maximumFractionDigits: 1,
                                })}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    Despesas anuais por categoria
                  </h2>
                  <CategoryBreakdownList items={annual.expensesByCategory} tone="expense" />
                </Card>
                <Card className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    Receitas anuais por categoria
                  </h2>
                  <CategoryBreakdownList items={annual.incomesByCategory} tone="income" />
                </Card>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* Aba Comparação */}
      {activeTab === 'comparison' ? (
        <div role="tabpanel" className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={applyCurrentVsPreviousMonth}>
                Mês atual vs anterior
              </Button>
              <Button variant="secondary" size="sm" onClick={applyCurrentVsPreviousQuarter}>
                Trimestre atual vs anterior
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormInput
                label="Período A — Início"
                type="date"
                value={fromA}
                onChange={(e) => setFromA(e.target.value)}
              />
              <FormInput
                label="Período A — Fim"
                type="date"
                value={toA}
                onChange={(e) => setToA(e.target.value)}
              />
              <FormInput
                label="Período B — Início"
                type="date"
                value={fromB}
                onChange={(e) => setFromB(e.target.value)}
              />
              <FormInput
                label="Período B — Fim"
                type="date"
                value={toB}
                onChange={(e) => setToB(e.target.value)}
              />
            </div>
            {invalidComparisonRange ? (
              <ErrorAlert message="A data inicial deve ser menor ou igual à data final em ambos os períodos." />
            ) : null}
          </Card>

          {!invalidComparisonRange ? (
            comparisonQuery.isError ? (
              <ErrorAlert message="Não foi possível comparar os períodos selecionados." />
            ) : comparisonQuery.isLoading || !comparison ? (
              <p className="text-sm text-slate-500">Comparando períodos...</p>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  <Card className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Receitas (A vs B)
                    </p>
                    <p className="text-xl font-bold text-emerald-700">
                      <MoneyValue cents={comparison.periodA.incomeCents} />
                    </p>
                    <p className="text-xs text-slate-500">
                      Período B: <MoneyValue cents={comparison.periodB.incomeCents} />
                    </p>
                    <div className="flex items-center gap-2">
                      <DeltaBadge percent={comparison.deltas.incomeDeltaPercent} />
                      <MoneyValue
                        cents={comparison.deltas.incomeDeltaCents}
                        colored
                        className="text-xs font-medium"
                      />
                    </div>
                  </Card>

                  <Card className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Despesas (A vs B)
                    </p>
                    <p className="text-xl font-bold text-rose-700">
                      <MoneyValue cents={comparison.periodA.expenseCents} />
                    </p>
                    <p className="text-xs text-slate-500">
                      Período B: <MoneyValue cents={comparison.periodB.expenseCents} />
                    </p>
                    <div className="flex items-center gap-2">
                      <DeltaBadge percent={comparison.deltas.expenseDeltaPercent} invertSentiment />
                      <MoneyValue
                        cents={comparison.deltas.expenseDeltaCents}
                        className="text-xs font-medium text-slate-700"
                      />
                    </div>
                  </Card>

                  <Card className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Resultado (A vs B)
                    </p>
                    <p className="text-xl font-bold">
                      <MoneyValue cents={comparison.periodA.resultCents} colored />
                    </p>
                    <p className="text-xs text-slate-500">
                      Período B: <MoneyValue cents={comparison.periodB.resultCents} colored />
                    </p>
                    <div className="flex items-center gap-2">
                      <DeltaBadge percent={comparison.deltas.resultDeltaPercent} />
                      <MoneyValue
                        cents={comparison.deltas.resultDeltaCents}
                        colored
                        className="text-xs font-medium"
                      />
                    </div>
                  </Card>
                </div>

                <Card className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Variação por categoria</h2>
                  {comparison.categoryDiffs.length === 0 ? (
                    <EmptyState
                      title="Sem movimentações nos períodos selecionados"
                      description="Ajuste as datas para comparar categorias com lançamentos realizados."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="py-2 pr-4">Categoria</th>
                            <th className="py-2 pr-4">Tipo</th>
                            <th className="py-2 pr-4 text-right">Período A</th>
                            <th className="py-2 pr-4 text-right">Período B</th>
                            <th className="py-2 pr-4 text-right">Delta (R$)</th>
                            <th className="py-2 text-right">Variação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {comparison.categoryDiffs.map((diff) => (
                            <tr key={`${diff.type}-${diff.categoryId ?? 'none'}`}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {diff.categoryName}
                              </td>
                              <td className="py-2.5 pr-4">
                                <Badge tone={diff.type === 'INCOME' ? 'success' : 'danger'}>
                                  {diff.type === 'INCOME' ? 'Receita' : 'Despesa'}
                                </Badge>
                              </td>
                              <td className="py-2.5 pr-4 text-right">
                                <MoneyValue cents={diff.periodACents} />
                              </td>
                              <td className="py-2.5 pr-4 text-right text-slate-600">
                                <MoneyValue cents={diff.periodBCents} />
                              </td>
                              <td className="py-2.5 pr-4 text-right font-semibold">
                                <MoneyValue
                                  cents={diff.deltaCents}
                                  colored={diff.type === 'INCOME'}
                                />
                              </td>
                              <td className="py-2.5 text-right">
                                <DeltaBadge
                                  percent={diff.deltaPercent}
                                  invertSentiment={diff.type === 'EXPENSE'}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
