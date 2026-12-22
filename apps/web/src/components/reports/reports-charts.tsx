import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { EmptyState, MoneyValue } from '@/components/ui/primitives';
import type { AnnualMonthPoint, CategoryBreakdownItem } from '@/lib/api-client';
import { formatCents } from '@/lib/money';

export function DeltaBadge({
  percent,
  invertSentiment = false,
  label,
}: {
  percent: number | null;
  invertSentiment?: boolean;
  label?: string;
}) {
  if (percent === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        {label ? `${label}: ` : ''}Sem base
      </span>
    );
  }

  const isPositive = percent > 0;
  const isNegative = percent < 0;
  const isGood = invertSentiment ? isNegative : isPositive;
  const isBad = invertSentiment ? isPositive : isNegative;

  const toneClass = isGood
    ? 'bg-emerald-100 text-emerald-800'
    : isBad
      ? 'bg-rose-100 text-rose-800'
      : 'bg-slate-100 text-slate-700';

  const Icon = isPositive ? ArrowUpRight : isNegative ? ArrowDownRight : Minus;
  const sign = isPositive ? '+' : '';
  const formatted = `${sign}${percent.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${toneClass}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{label ? `${label} ${formatted}` : formatted}</span>
    </span>
  );
}

export function MonthlyEvolutionChart({
  months,
  emptyTitle = 'Sem movimentação no período',
  emptyDescription = 'Registre receitas e despesas realizadas para visualizar a evolução mensal.',
}: {
  months: AnnualMonthPoint[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const maxValue = months.reduce(
    (max, item) => Math.max(max, item.incomeCents, item.expenseCents),
    0,
  );

  if (months.length === 0 || maxValue === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const chartSummary = months
    .map(
      (m) =>
        `${m.label}: receitas ${formatCents(m.incomeCents)}, despesas ${formatCents(m.expenseCents)}`,
    )
    .join('; ');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
          Receitas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" aria-hidden="true" />
          Despesas
        </span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div
          role="img"
          aria-label={`Evolução mensal de receitas e despesas. ${chartSummary}`}
          className="flex h-52 min-w-[320px] items-end gap-2 border-b border-slate-200 px-1 pt-4"
        >
          {months.map((item) => {
            const incomeHeight = Math.round((item.incomeCents / maxValue) * 100);
            const expenseHeight = Math.round((item.expenseCents / maxValue) * 100);
            return (
              <div key={item.month} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-40 w-full items-end justify-center gap-1">
                  <div
                    className="w-full max-w-5 rounded-t-xs bg-emerald-600 transition-all"
                    style={{ height: `${item.incomeCents > 0 ? Math.max(4, incomeHeight) : 0}%` }}
                    title={`${item.label} — Receitas: ${formatCents(item.incomeCents)}`}
                  />
                  <div
                    className="w-full max-w-5 rounded-t-xs bg-rose-500 transition-all"
                    style={{ height: `${item.expenseCents > 0 ? Math.max(4, expenseHeight) : 0}%` }}
                    title={`${item.label} — Despesas: ${formatCents(item.expenseCents)}`}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-600">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CategoryBreakdownList({
  items,
  tone = 'expense',
  emptyTitle = 'Sem lançamentos no período',
  emptyDescription = 'Nenhuma transação realizada foi encontrada para esta visão.',
}: {
  items: CategoryBreakdownItem[];
  tone?: 'expense' | 'income';
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const fallbackColor = tone === 'income' ? '#059669' : '#e11d48';

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const barColor = item.color ?? fallbackColor;
        const barWidth = Math.min(100, Math.max(2, item.sharePercent));
        return (
          <li key={`${item.categoryId ?? 'none'}-${item.categoryName}`} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: barColor }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-slate-800">{item.categoryName}</span>
                <span className="shrink-0 text-xs text-slate-500">({item.transactionCount})</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs sm:text-sm">
                <MoneyValue cents={item.totalCents} className="font-semibold text-slate-900" />
                <span className="w-12 text-right tabular-nums text-slate-500">
                  {item.sharePercent.toLocaleString('pt-BR', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  %
                </span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label={`Participação de ${item.categoryName}`}
              aria-valuenow={item.sharePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${barWidth}%`, backgroundColor: barColor }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
