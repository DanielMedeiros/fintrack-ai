import type {
  AnnualMonthPoint,
  AnnualReportResponse,
  CategoryBreakdownItem,
  CategoryComparisonItem,
  MonthlyReportResponse,
  PeriodComparisonResponse,
  UpcomingDueItem,
  UpcomingDueResponse,
} from '@fintrack/contracts';
import type { Prisma } from '@fintrack/database';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { fromDateOnly, toDateOnly } from '../common/utils/dates';
import { PrismaService } from '../database/prisma.service';
import { buildTransactionsCsv } from './csv.utils';
import type {
  AnnualReportQueryDto,
  ExportCsvQueryDto,
  MonthlyReportQueryDto,
  PeriodComparisonQueryDto,
  UpcomingDueQueryDto,
} from './reports.schemas';
import {
  computeDeltaPercent,
  computeSavingsRatePercent,
  computeSharePercent,
  getMonthUtcRange,
  getPreviousMonth,
  getYearUtcRange,
  PT_BR_MONTH_LABELS,
} from './reports.utils';

const MAX_CSV_EXPORT_ROWS = 10_000;
const MAX_UPCOMING_ITEMS_PER_SOURCE = 100;

interface CategoryMeta {
  name: string;
  color: string | null;
  icon: string | null;
}

interface ExportCsvResult {
  filename: string;
  csv: string;
  rowCount: number;
}

@Injectable()
export class ReportsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async getMonthlyReport(
    userId: string,
    query: MonthlyReportQueryDto,
  ): Promise<MonthlyReportResponse> {
    const now = new Date();
    const month = query.month ?? now.getUTCMonth() + 1;
    const year = query.year ?? now.getUTCFullYear();
    const previous = getPreviousMonth(month, year);

    const currentRange = getMonthUtcRange(month, year);
    const previousRange = getMonthUtcRange(previous.month, previous.year);

    const [currentGrouped, previousGrouped, categoryGrouped, budgets] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['type', 'status'],
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          occurredOn: { gte: currentRange.start, lte: currentRange.end },
        },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          status: 'SETTLED',
          occurredOn: { gte: previousRange.start, lte: previousRange.end },
        },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId', 'type'],
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          status: 'SETTLED',
          occurredOn: { gte: currentRange.start, lte: currentRange.end },
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
      this.prisma.budget.findMany({
        where: { userId, month, year },
        select: { categoryId: true, limitAmountCents: true },
      }),
    ]);

    let settledIncome = 0;
    let settledExpense = 0;
    let pendingIncome = 0;
    let pendingExpense = 0;

    for (const row of currentGrouped) {
      const amount = row._sum.amountCents ?? 0;
      if (row.status === 'SETTLED') {
        if (row.type === 'INCOME') settledIncome += amount;
        else settledExpense += amount;
      } else {
        if (row.type === 'INCOME') pendingIncome += amount;
        else pendingExpense += amount;
      }
    }

    let previousIncome = 0;
    let previousExpense = 0;
    for (const row of previousGrouped) {
      const amount = row._sum.amountCents ?? 0;
      if (row.type === 'INCOME') previousIncome += amount;
      else previousExpense += amount;
    }

    const resultCents = settledIncome - settledExpense;
    const previousResultCents = previousIncome - previousExpense;

    const categoryIds = Array.from(
      new Set(
        categoryGrouped.map((row) => row.categoryId).filter((id): id is string => id !== null),
      ),
    );
    const categoryMap = await this.loadCategoryMetaMap(userId, categoryIds);

    const expenseRows = categoryGrouped.filter((row) => row.type === 'EXPENSE');
    const incomeRows = categoryGrouped.filter((row) => row.type === 'INCOME');

    const expensesByCategory = this.buildBreakdown(expenseRows, categoryMap, settledExpense);
    const incomesByCategory = this.buildBreakdown(incomeRows, categoryMap, settledIncome);

    const spentByCategory = new Map<string, number>();
    for (const row of expenseRows) {
      if (row.categoryId) {
        spentByCategory.set(row.categoryId, row._sum.amountCents ?? 0);
      }
    }

    let totalBudgetedCents = 0;
    let totalSpentCents = 0;
    let okCount = 0;
    let warningCount = 0;
    let exceededCount = 0;

    for (const budget of budgets) {
      const spent = spentByCategory.get(budget.categoryId) ?? 0;
      totalBudgetedCents += budget.limitAmountCents;
      totalSpentCents += spent;

      const usagePercent = Math.round((spent / budget.limitAmountCents) * 100);
      if (spent >= budget.limitAmountCents) {
        exceededCount += 1;
      } else if (usagePercent >= 80) {
        warningCount += 1;
      } else {
        okCount += 1;
      }
    }

    return {
      month,
      year,
      from: currentRange.from,
      to: currentRange.to,
      settled: {
        incomeCents: settledIncome,
        expenseCents: settledExpense,
        resultCents,
        savingsRatePercent: computeSavingsRatePercent(settledIncome, settledExpense),
      },
      pending: {
        incomeCents: pendingIncome,
        expenseCents: pendingExpense,
      },
      previousPeriod: {
        month: previous.month,
        year: previous.year,
        incomeCents: previousIncome,
        expenseCents: previousExpense,
        resultCents: previousResultCents,
      },
      comparison: {
        incomeDeltaCents: settledIncome - previousIncome,
        incomeDeltaPercent: computeDeltaPercent(settledIncome, previousIncome),
        expenseDeltaCents: settledExpense - previousExpense,
        expenseDeltaPercent: computeDeltaPercent(settledExpense, previousExpense),
        resultDeltaCents: resultCents - previousResultCents,
        resultDeltaPercent: computeDeltaPercent(resultCents, previousResultCents),
      },
      expensesByCategory,
      incomesByCategory,
      budgetSummary: {
        totalBudgetedCents,
        totalSpentCents,
        okCount,
        warningCount,
        exceededCount,
      },
    };
  }

  async getAnnualReport(
    userId: string,
    query: AnnualReportQueryDto,
  ): Promise<AnnualReportResponse> {
    const year = query.year ?? new Date().getUTCFullYear();
    const yearRange = getYearUtcRange(year);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        transferGroupId: null,
        status: 'SETTLED',
        occurredOn: { gte: yearRange.start, lte: yearRange.end },
      },
      select: {
        type: true,
        amountCents: true,
        occurredOn: true,
        categoryId: true,
      },
    });

    const monthlyIncome = new Array<number>(12).fill(0);
    const monthlyExpense = new Array<number>(12).fill(0);
    const expenseCategoryAgg = new Map<string | null, { totalCents: number; count: number }>();
    const incomeCategoryAgg = new Map<string | null, { totalCents: number; count: number }>();

    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      const monthIndex = tx.occurredOn.getUTCMonth();
      if (tx.type === 'INCOME') {
        monthlyIncome[monthIndex] = (monthlyIncome[monthIndex] ?? 0) + tx.amountCents;
        totalIncome += tx.amountCents;
        const entry = incomeCategoryAgg.get(tx.categoryId) ?? { totalCents: 0, count: 0 };
        entry.totalCents += tx.amountCents;
        entry.count += 1;
        incomeCategoryAgg.set(tx.categoryId, entry);
      } else {
        monthlyExpense[monthIndex] = (monthlyExpense[monthIndex] ?? 0) + tx.amountCents;
        totalExpense += tx.amountCents;
        const entry = expenseCategoryAgg.get(tx.categoryId) ?? { totalCents: 0, count: 0 };
        entry.totalCents += tx.amountCents;
        entry.count += 1;
        expenseCategoryAgg.set(tx.categoryId, entry);
      }
    }

    const months: AnnualMonthPoint[] = PT_BR_MONTH_LABELS.map((label, idx) => {
      const incomeCents = monthlyIncome[idx] ?? 0;
      const expenseCents = monthlyExpense[idx] ?? 0;
      return {
        month: idx + 1,
        label,
        incomeCents,
        expenseCents,
        resultCents: incomeCents - expenseCents,
        savingsRatePercent: computeSavingsRatePercent(incomeCents, expenseCents),
      };
    });

    const activeMonths = months.filter((m) => m.incomeCents > 0 || m.expenseCents > 0);
    let bestMonth: AnnualMonthPoint | null = null;
    let worstMonth: AnnualMonthPoint | null = null;

    if (activeMonths.length > 0) {
      bestMonth = activeMonths.reduce((best, item) =>
        item.resultCents > best.resultCents ? item : best,
      );
      worstMonth = activeMonths.reduce((worst, item) =>
        item.resultCents < worst.resultCents ? item : worst,
      );
    }

    const categoryIds = Array.from(
      new Set(
        [...expenseCategoryAgg.keys(), ...incomeCategoryAgg.keys()].filter(
          (id): id is string => id !== null,
        ),
      ),
    );
    const categoryMap = await this.loadCategoryMetaMap(userId, categoryIds);

    const expensesByCategory = this.buildBreakdownFromMap(
      expenseCategoryAgg,
      categoryMap,
      totalExpense,
    );
    const incomesByCategory = this.buildBreakdownFromMap(
      incomeCategoryAgg,
      categoryMap,
      totalIncome,
    );

    const totalResult = totalIncome - totalExpense;

    return {
      year,
      months,
      totals: {
        incomeCents: totalIncome,
        expenseCents: totalExpense,
        resultCents: totalResult,
        savingsRatePercent: computeSavingsRatePercent(totalIncome, totalExpense),
        averageMonthlyIncomeCents: Math.round(totalIncome / 12),
        averageMonthlyExpenseCents: Math.round(totalExpense / 12),
      },
      bestMonth,
      worstMonth,
      expensesByCategory,
      incomesByCategory,
    };
  }

  async getPeriodComparison(
    userId: string,
    query: PeriodComparisonQueryDto,
  ): Promise<PeriodComparisonResponse> {
    const startA = fromDateOnly(query.fromA);
    const endA = fromDateOnly(query.toA);
    const startB = fromDateOnly(query.fromB);
    const endB = fromDateOnly(query.toB);

    const [groupedA, groupedB] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['categoryId', 'type'],
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          status: 'SETTLED',
          occurredOn: { gte: startA, lte: endA },
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId', 'type'],
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          status: 'SETTLED',
          occurredOn: { gte: startB, lte: endB },
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
    ]);

    const metricsA = this.summarizeGroupedPeriod(query.fromA, query.toA, groupedA);
    const metricsB = this.summarizeGroupedPeriod(query.fromB, query.toB, groupedB);

    const categoryIds = Array.from(
      new Set(
        [...groupedA, ...groupedB]
          .map((row) => row.categoryId)
          .filter((id): id is string => id !== null),
      ),
    );
    const categoryMap = await this.loadCategoryMetaMap(userId, categoryIds);

    const diffMap = new Map<
      string,
      {
        categoryId: string | null;
        type: 'INCOME' | 'EXPENSE';
        periodACents: number;
        periodBCents: number;
      }
    >();

    for (const row of groupedA) {
      const key = `${row.type}:${row.categoryId ?? 'none'}`;
      const existing = diffMap.get(key) ?? {
        categoryId: row.categoryId,
        type: row.type,
        periodACents: 0,
        periodBCents: 0,
      };
      existing.periodACents += row._sum.amountCents ?? 0;
      diffMap.set(key, existing);
    }

    for (const row of groupedB) {
      const key = `${row.type}:${row.categoryId ?? 'none'}`;
      const existing = diffMap.get(key) ?? {
        categoryId: row.categoryId,
        type: row.type,
        periodACents: 0,
        periodBCents: 0,
      };
      existing.periodBCents += row._sum.amountCents ?? 0;
      diffMap.set(key, existing);
    }

    const categoryDiffs: CategoryComparisonItem[] = Array.from(diffMap.values())
      .map((entry) => {
        const meta = entry.categoryId ? categoryMap.get(entry.categoryId) : undefined;
        const deltaCents = entry.periodACents - entry.periodBCents;
        return {
          categoryId: entry.categoryId,
          categoryName: meta?.name ?? 'Sem categoria',
          type: entry.type,
          color: meta?.color ?? null,
          periodACents: entry.periodACents,
          periodBCents: entry.periodBCents,
          deltaCents,
          deltaPercent: computeDeltaPercent(entry.periodACents, entry.periodBCents),
        };
      })
      .sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents));

    return {
      periodA: metricsA,
      periodB: metricsB,
      deltas: {
        incomeDeltaCents: metricsA.incomeCents - metricsB.incomeCents,
        incomeDeltaPercent: computeDeltaPercent(metricsA.incomeCents, metricsB.incomeCents),
        expenseDeltaCents: metricsA.expenseCents - metricsB.expenseCents,
        expenseDeltaPercent: computeDeltaPercent(metricsA.expenseCents, metricsB.expenseCents),
        resultDeltaCents: metricsA.resultCents - metricsB.resultCents,
        resultDeltaPercent: computeDeltaPercent(metricsA.resultCents, metricsB.resultCents),
      },
      categoryDiffs,
    };
  }

  async getUpcomingDue(userId: string, query: UpcomingDueQueryDto): Promise<UpcomingDueResponse> {
    const todayStr = toDateOnly(new Date());
    const todayUtc = fromDateOnly(todayStr);
    const untilUtc = new Date(
      Date.UTC(
        todayUtc.getUTCFullYear(),
        todayUtc.getUTCMonth(),
        todayUtc.getUTCDate() + query.days,
      ),
    );

    const [pendingTransactions, recurringTransactions] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          transferGroupId: null,
          status: 'PENDING',
          occurredOn: { lte: untilUtc },
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
        orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }],
        take: MAX_UPCOMING_ITEMS_PER_SOURCE,
      }),
      this.prisma.recurringTransaction.findMany({
        where: {
          userId,
          isActive: true,
          nextRunDate: { lte: untilUtc },
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
        orderBy: [{ nextRunDate: 'asc' }, { createdAt: 'asc' }],
        take: MAX_UPCOMING_ITEMS_PER_SOURCE,
      }),
    ]);

    const items: UpcomingDueItem[] = [
      ...pendingTransactions.map((tx): UpcomingDueItem => {
        const dueDate = toDateOnly(tx.occurredOn);
        return {
          source: 'TRANSACTION',
          id: tx.id,
          description: tx.description,
          type: tx.type,
          amountCents: tx.amountCents,
          dueDate,
          accountName: tx.account.name,
          categoryName: tx.category?.name ?? null,
          overdue: dueDate < todayStr,
        };
      }),
      ...recurringTransactions.map((rec): UpcomingDueItem => {
        const dueDate = toDateOnly(rec.nextRunDate);
        return {
          source: 'RECURRING',
          id: rec.id,
          description: rec.description,
          type: rec.type,
          amountCents: rec.amountCents,
          dueDate,
          accountName: rec.account.name,
          categoryName: rec.category.name,
          overdue: dueDate < todayStr,
          frequency: rec.frequency,
        };
      }),
    ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    let overdueCount = 0;
    let totalExpenseCents = 0;
    let totalIncomeCents = 0;

    for (const item of items) {
      if (item.overdue) overdueCount += 1;
      if (item.type === 'EXPENSE') totalExpenseCents += item.amountCents;
      else totalIncomeCents += item.amountCents;
    }

    return {
      asOf: todayStr,
      days: query.days,
      overdueCount,
      totalExpenseCents,
      totalIncomeCents,
      items,
    };
  }

  async exportTransactionsCsv(userId: string, query: ExportCsvQueryDto): Promise<ExportCsvResult> {
    const occurredOn: Prisma.DateTimeFilter = {};
    if (query.from) occurredOn.gte = fromDateOnly(query.from);
    if (query.to) occurredOn.lte = fromDateOnly(query.to);

    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { occurredOn } : {}),
      ...(query.includeTransfers ? {} : { transferGroupId: null }),
    };

    const rows = await this.prisma.transaction.findMany({
      where,
      include: {
        account: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
      take: MAX_CSV_EXPORT_ROWS + 1,
    });

    if (rows.length > MAX_CSV_EXPORT_ROWS) {
      throw new BadRequestException(
        'A exportação excede o limite de 10.000 transações. Filtre por um período menor.',
      );
    }

    const csv = buildTransactionsCsv(
      rows.map((row) => ({
        occurredOn: toDateOnly(row.occurredOn),
        description: row.description,
        type: row.type,
        status: row.status,
        categoryName: row.transferGroupId
          ? 'Transferência'
          : (row.category?.name ?? 'Sem categoria'),
        accountName: row.account.name,
        amountCents: row.amountCents,
        isTransfer: row.transferGroupId !== null,
      })),
    );

    const filename = `fintrack-transacoes-${toDateOnly(new Date())}.csv`;

    await this.audit.record({
      userId,
      action: 'report.csv_exported',
      entity: 'Report',
      entityId: userId,
      metadata: {
        rowCount: rows.length,
        from: query.from ?? null,
        to: query.to ?? null,
        type: query.type ?? null,
        status: query.status ?? null,
        includeTransfers: query.includeTransfers,
      },
    });

    return {
      filename,
      csv,
      rowCount: rows.length,
    };
  }

  private async loadCategoryMetaMap(
    userId: string,
    categoryIds: string[],
  ): Promise<Map<string, CategoryMeta>> {
    if (categoryIds.length === 0) {
      return new Map();
    }

    const categories = await this.prisma.category.findMany({
      where: { userId, id: { in: categoryIds } },
      select: { id: true, name: true, color: true, icon: true },
    });

    const map = new Map<string, CategoryMeta>();
    for (const cat of categories) {
      map.set(cat.id, { name: cat.name, color: cat.color, icon: cat.icon });
    }
    return map;
  }

  private buildBreakdown(
    rows: Array<{
      categoryId: string | null;
      _sum: { amountCents: number | null };
      _count: { _all: number };
    }>,
    categoryMap: Map<string, CategoryMeta>,
    totalCents: number,
  ): CategoryBreakdownItem[] {
    return rows
      .map((row): CategoryBreakdownItem => {
        const meta = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
        const sum = row._sum.amountCents ?? 0;
        return {
          categoryId: row.categoryId,
          categoryName: meta?.name ?? 'Sem categoria',
          color: meta?.color ?? null,
          icon: meta?.icon ?? null,
          totalCents: sum,
          transactionCount: row._count._all,
          sharePercent: computeSharePercent(sum, totalCents),
        };
      })
      .sort((a, b) => b.totalCents - a.totalCents);
  }

  private buildBreakdownFromMap(
    agg: Map<string | null, { totalCents: number; count: number }>,
    categoryMap: Map<string, CategoryMeta>,
    totalCents: number,
  ): CategoryBreakdownItem[] {
    return Array.from(agg.entries())
      .map(([categoryId, data]): CategoryBreakdownItem => {
        const meta = categoryId ? categoryMap.get(categoryId) : undefined;
        return {
          categoryId,
          categoryName: meta?.name ?? 'Sem categoria',
          color: meta?.color ?? null,
          icon: meta?.icon ?? null,
          totalCents: data.totalCents,
          transactionCount: data.count,
          sharePercent: computeSharePercent(data.totalCents, totalCents),
        };
      })
      .sort((a, b) => b.totalCents - a.totalCents);
  }

  private summarizeGroupedPeriod(
    from: string,
    to: string,
    rows: Array<{
      type: 'INCOME' | 'EXPENSE';
      _sum: { amountCents: number | null };
      _count: { _all: number };
    }>,
  ) {
    let incomeCents = 0;
    let expenseCents = 0;
    let transactionCount = 0;

    for (const row of rows) {
      const sum = row._sum.amountCents ?? 0;
      if (row.type === 'INCOME') incomeCents += sum;
      else expenseCents += sum;
      transactionCount += row._count._all;
    }

    return {
      from,
      to,
      incomeCents,
      expenseCents,
      resultCents: incomeCents - expenseCents,
      transactionCount,
    };
  }
}
