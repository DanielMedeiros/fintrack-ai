import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AnnualReportResponse,
  MonthlyReportResponse,
  PeriodComparisonResponse,
  UpcomingDueResponse,
} from '@fintrack/contracts';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { signJwtToken } from '../src/common/guards/jwt-auth.guard';
import { fromDateOnly, toDateOnly } from '../src/common/utils/dates';
import { PrismaService } from '../src/database/prisma.service';

const TEST_JWT_SECRET = 'fintrack_e2e_reports_secret_at_least_32_chars';

describe('Reports & CSV Export (E2E)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let userAId: string;
  let userBId: string;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    process.env['JWT_SECRET'] = TEST_JWT_SECRET;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);

    const suffix = Date.now();
    const userA = await prisma.user.create({
      data: {
        email: `reports-user-a-${suffix}@fintrack.local`,
        passwordHash: 'hash_placeholder',
        fullName: 'Reports User A',
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: `reports-user-b-${suffix}@fintrack.local`,
        passwordHash: 'hash_placeholder',
        fullName: 'Reports User B',
      },
    });

    userAId = userA.id;
    userBId = userB.id;
    tokenA = signJwtToken({ sub: userAId, email: userA.email }, 3600, TEST_JWT_SECRET);
    tokenB = signJwtToken({ sub: userBId, email: userB.email }, 3600, TEST_JWT_SECRET);

    // Seed Accounts & Categories for User A
    const accA1 = await prisma.financialAccount.create({
      data: { userId: userAId, name: 'Conta Principal', type: 'CHECKING', initialBalanceCents: 0 },
    });
    const accA2 = await prisma.financialAccount.create({
      data: { userId: userAId, name: 'Reserva', type: 'SAVINGS', initialBalanceCents: 0 },
    });
    const catIncomeA = await prisma.category.create({
      data: { userId: userAId, name: 'Salário', type: 'INCOME', color: '#059669' },
    });
    const catFoodA = await prisma.category.create({
      data: { userId: userAId, name: 'Alimentação', type: 'EXPENSE', color: '#e11d48' },
    });
    const catHousingA = await prisma.category.create({
      data: { userId: userAId, name: 'Moradia', type: 'EXPENSE', color: '#2563eb' },
    });

    // Seed User B data (should never leak to User A)
    const accB = await prisma.financialAccount.create({
      data: { userId: userBId, name: 'Conta B', type: 'CHECKING', initialBalanceCents: 0 },
    });
    const catB = await prisma.category.create({
      data: { userId: userBId, name: 'Renda B', type: 'INCOME' },
    });
    await prisma.transaction.create({
      data: {
        userId: userBId,
        accountId: accB.id,
        categoryId: catB.id,
        type: 'INCOME',
        status: 'SETTLED',
        amountCents: 999_900,
        occurredOn: fromDateOnly('2026-01-10'),
        description: 'Segredo do User B',
      },
    });

    // Dezembro 2025 (mês anterior à virada de ano para Jan 2026)
    await prisma.transaction.createMany({
      data: [
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catIncomeA.id,
          type: 'INCOME',
          status: 'SETTLED',
          amountCents: 400_000,
          occurredOn: fromDateOnly('2025-12-05'),
          description: 'Salário Dezembro',
        },
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catFoodA.id,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 100_000,
          occurredOn: fromDateOnly('2025-12-12'),
          description: 'Mercado Dezembro',
        },
      ],
    });

    // Janeiro 2026 (mês principal testado)
    await prisma.transaction.createMany({
      data: [
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catIncomeA.id,
          type: 'INCOME',
          status: 'SETTLED',
          amountCents: 500_000,
          occurredOn: fromDateOnly('2026-01-05'),
          description: 'Salário Janeiro',
        },
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catFoodA.id,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 80_000,
          occurredOn: fromDateOnly('2026-01-10'),
          description: "=CMD|'/C calc'!A0",
        },
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catHousingA.id,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 120_000,
          occurredOn: fromDateOnly('2026-01-15'),
          description: 'Aluguel Janeiro',
        },
        // Pendente no mês
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catFoodA.id,
          type: 'EXPENSE',
          status: 'PENDING',
          amountCents: 20_000,
          occurredOn: fromDateOnly('2026-01-25'),
          description: 'Restaurante pendente',
        },
        // Transferência (deve ser excluída dos relatórios, incluída no CSV se includeTransfers=true)
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: null,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 50_000,
          occurredOn: fromDateOnly('2026-01-20'),
          description: 'Transferência para Reserva',
          transferGroupId: 'trf-group-reports-1',
        },
        {
          userId: userAId,
          accountId: accA2.id,
          categoryId: null,
          type: 'INCOME',
          status: 'SETTLED',
          amountCents: 50_000,
          occurredOn: fromDateOnly('2026-01-20'),
          description: 'Transferência para Reserva',
          transferGroupId: 'trf-group-reports-1',
        },
        // Soft-deleted (deve ser ignorada em tudo)
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catFoodA.id,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 99_999,
          occurredOn: fromDateOnly('2026-01-18'),
          description: 'Excluída',
          deletedAt: new Date(),
        },
      ],
    });

    // Fevereiro 2026 (para relatório anual)
    await prisma.transaction.createMany({
      data: [
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catIncomeA.id,
          type: 'INCOME',
          status: 'SETTLED',
          amountCents: 300_000,
          occurredOn: fromDateOnly('2026-02-05'),
          description: 'Salário Fevereiro',
        },
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catHousingA.id,
          type: 'EXPENSE',
          status: 'SETTLED',
          amountCents: 350_000,
          occurredOn: fromDateOnly('2026-02-15'),
          description: 'Despesa alta Fevereiro',
        },
      ],
    });

    // Orçamentos de Jan 2026: Alimentação = 100.000 (gasto 80.000 -> WARNING), Moradia = 100.000 (gasto 120.000 -> EXCEEDED)
    await prisma.budget.createMany({
      data: [
        {
          userId: userAId,
          categoryId: catFoodA.id,
          month: 1,
          year: 2026,
          limitAmountCents: 100_000,
        },
        {
          userId: userAId,
          categoryId: catHousingA.id,
          month: 1,
          year: 2026,
          limitAmountCents: 100_000,
        },
      ],
    });

    // Recorrências para /reports/upcoming (uma ativa em +5 dias, uma inativa)
    const today = new Date();
    const plus5 = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 5),
    );
    const minus2 = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 2),
    );

    await prisma.transaction.create({
      data: {
        userId: userAId,
        accountId: accA1.id,
        categoryId: catFoodA.id,
        type: 'EXPENSE',
        status: 'PENDING',
        amountCents: 15_000,
        occurredOn: fromDateOnly(toDateOnly(minus2)),
        description: 'Fatura atrasada',
      },
    });

    await prisma.recurringTransaction.createMany({
      data: [
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catHousingA.id,
          type: 'EXPENSE',
          amountCents: 120_000,
          description: 'Internet Fibra',
          frequency: 'MONTHLY',
          startDate: fromDateOnly(toDateOnly(plus5)),
          nextRunDate: fromDateOnly(toDateOnly(plus5)),
          isActive: true,
        },
        {
          userId: userAId,
          accountId: accA1.id,
          categoryId: catHousingA.id,
          type: 'EXPENSE',
          amountCents: 99_000,
          description: 'Recorrência Pausada',
          frequency: 'MONTHLY',
          startDate: fromDateOnly(toDateOnly(plus5)),
          nextRunDate: fromDateOnly(toDateOnly(plus5)),
          isActive: false,
        },
      ],
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({
        where: { id: { in: [userAId, userBId].filter(Boolean) } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('retorna relatório mensal com virada de ano, exclusão de transferências/deletados e resumo de orçamentos', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/monthly?month=1&year=2026',
      headers: { authorization: `Bearer ${tokenA}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as MonthlyReportResponse;

    expect(body.month).toBe(1);
    expect(body.year).toBe(2026);
    expect(body.settled).toEqual({
      incomeCents: 500_000,
      expenseCents: 200_000,
      resultCents: 300_000,
      savingsRatePercent: 60,
    });
    expect(body.pending).toEqual({
      incomeCents: 0,
      expenseCents: 20_000,
    });
    expect(body.previousPeriod).toEqual({
      month: 12,
      year: 2025,
      incomeCents: 400_000,
      expenseCents: 100_000,
      resultCents: 300_000,
    });
    expect(body.comparison.incomeDeltaCents).toBe(100_000);
    expect(body.comparison.incomeDeltaPercent).toBe(25);
    expect(body.comparison.expenseDeltaCents).toBe(100_000);
    expect(body.comparison.expenseDeltaPercent).toBe(100);
    expect(body.comparison.resultDeltaCents).toBe(0);
    expect(body.comparison.resultDeltaPercent).toBe(0);

    expect(body.expensesByCategory).toHaveLength(2);
    expect(body.expensesByCategory[0]?.categoryName).toBe('Moradia');
    expect(body.expensesByCategory[0]?.totalCents).toBe(120_000);
    expect(body.expensesByCategory[0]?.sharePercent).toBe(60);
    expect(body.expensesByCategory[1]?.categoryName).toBe('Alimentação');
    expect(body.expensesByCategory[1]?.totalCents).toBe(80_000);
    expect(body.expensesByCategory[1]?.sharePercent).toBe(40);

    expect(body.budgetSummary).toEqual({
      totalBudgetedCents: 200_000,
      totalSpentCents: 200_000,
      okCount: 0,
      warningCount: 1,
      exceededCount: 1,
    });
  });

  it('retorna relatório anual com 12 meses, médias, melhor e pior mês', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/annual?year=2026',
      headers: { authorization: `Bearer ${tokenA}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as AnnualReportResponse;

    expect(body.year).toBe(2026);
    expect(body.months).toHaveLength(12);
    expect(body.totals.incomeCents).toBe(800_000);
    expect(body.totals.expenseCents).toBe(550_000);
    expect(body.totals.resultCents).toBe(250_000);
    expect(body.totals.averageMonthlyIncomeCents).toBe(Math.round(800_000 / 12));
    expect(body.totals.averageMonthlyExpenseCents).toBe(Math.round(550_000 / 12));
    expect(body.bestMonth?.month).toBe(1);
    expect(body.worstMonth?.month).toBe(2);
  });

  it('compara dois períodos e rejeita intervalo inválido (400)', async () => {
    const validRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/comparison?fromA=2026-01-01&toA=2026-01-31&fromB=2025-12-01&toB=2025-12-31',
      headers: { authorization: `Bearer ${tokenA}` },
    });

    expect(validRes.statusCode).toBe(200);
    const body = validRes.json() as PeriodComparisonResponse;
    expect(body.periodA.resultCents).toBe(300_000);
    expect(body.periodB.resultCents).toBe(300_000);
    expect(body.deltas.incomeDeltaCents).toBe(100_000);
    expect(body.categoryDiffs.length).toBeGreaterThanOrEqual(2);

    const invalidRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/comparison?fromA=2026-02-01&toA=2026-01-01&fromB=2025-12-01&toB=2025-12-31',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(invalidRes.statusCode).toBe(400);
  });

  it('lista próximos vencimentos (pendentes atrasadas + recorrentes ativas) respeitando isolamento', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/upcoming?days=30',
      headers: { authorization: `Bearer ${tokenA}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as UpcomingDueResponse;
    expect(body.overdueCount).toBeGreaterThanOrEqual(1);
    expect(body.items.some((i) => i.description === 'Fatura atrasada' && i.overdue)).toBe(true);
    expect(
      body.items.some((i) => i.description === 'Internet Fibra' && i.source === 'RECURRING'),
    ).toBe(true);
    expect(body.items.some((i) => i.description === 'Recorrência Pausada')).toBe(false);
    expect(body.items.some((i) => i.description === 'Segredo do User B')).toBe(false);

    const resB = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/upcoming?days=30',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(resB.statusCode).toBe(200);
    const bodyB = resB.json() as UpcomingDueResponse;
    expect(bodyB.items).toHaveLength(0);
  });

  it('exporta CSV seguro com UTF-8 BOM, filtros, proteção formula injection e auditoria', async () => {
    const resAll = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/export/csv?from=2026-01-01&to=2026-01-31&includeTransfers=true',
      headers: { authorization: `Bearer ${tokenA}` },
    });

    expect(resAll.statusCode).toBe(200);
    expect(resAll.headers['content-type']).toContain('text/csv');
    expect(resAll.headers['content-disposition']).toMatch(
      /^attachment; filename="fintrack-transacoes-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(resAll.headers['x-content-type-options']).toBe('nosniff');
    expect(resAll.headers['cache-control']).toBe('no-store');

    const payload = resAll.body;
    expect(payload.startsWith('\uFEFF')).toBe(true);
    // Neutralizou formula injection
    expect(payload).toContain("'=CMD|'/C calc'!A0");
    // Não inclui soft-deleted nem dados do User B
    expect(payload).not.toContain('Excluída');
    expect(payload).not.toContain('Segredo do User B');
    // Inclui transferência
    expect(payload).toContain('Transferência (Saída)');

    const resNoTransfers = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/export/csv?from=2026-01-01&to=2026-01-31&includeTransfers=false',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(resNoTransfers.statusCode).toBe(200);
    expect(resNoTransfers.body).not.toContain('Transferência (Saída)');

    const audit = await prisma.auditEvent.findFirst({
      where: { userId: userAId, action: 'report.csv_exported' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
  });

  it('mantém isolamento multi-tenant entre usuários nos relatórios mensais e anuais', async () => {
    const resBMonthly = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/monthly?month=1&year=2026',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(resBMonthly.statusCode).toBe(200);
    const bodyB = resBMonthly.json() as MonthlyReportResponse;
    expect(bodyB.settled.incomeCents).toBe(999_900);
    expect(bodyB.settled.expenseCents).toBe(0);
    expect(bodyB.expensesByCategory).toHaveLength(0);
  });
});
