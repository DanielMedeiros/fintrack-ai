import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { signJwtToken } from '../src/common/guards/jwt-auth.guard';
import { PrismaService } from '../src/database/prisma.service';

const TEST_JWT_SECRET = 'fintrack_e2e_advanced_secret_at_least_32_chars';

describe('Advanced Financial Core (E2E)', () => {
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
        email: `adv-user-a-${suffix}@fintrack.local`,
        passwordHash: 'hash_placeholder',
        fullName: 'User A',
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: `adv-user-b-${suffix}@fintrack.local`,
        passwordHash: 'hash_placeholder',
        fullName: 'User B',
      },
    });

    userAId = userA.id;
    userBId = userB.id;
    tokenA = signJwtToken({ sub: userAId, email: userA.email }, 3600, TEST_JWT_SECRET);
    tokenB = signJwtToken({ sub: userBId, email: userB.email }, 3600, TEST_JWT_SECRET);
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

  it('valida transferências pareadas, orçamentos (OK/WARNING/EXCEEDED), metas com aporte e transações recorrentes com isolamento multi-tenant', async () => {
    // 1. Provisionar categorias e duas contas para User A
    const catRes = await app.inject({
      method: 'GET',
      url: '/api/v1/categories',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(catRes.statusCode).toBe(200);
    const categories = catRes.json() as Array<{ id: string; type: string }>;
    const expenseCat = categories.find((c) => c.type === 'EXPENSE')!;
    const incomeCat = categories.find((c) => c.type === 'INCOME')!;

    const acc1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { name: 'Conta Corrente', type: 'CHECKING', initialBalanceCents: 100_000 },
    });
    const acc2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { name: 'Poupança', type: 'SAVINGS', initialBalanceCents: 20_000 },
    });
    const acc1 = acc1Res.json() as { id: string };
    const acc2 = acc2Res.json() as { id: string };

    // 2. Transferência entre contas (30.000 centavos)
    const transferRes = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/transfers',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        sourceAccountId: acc1.id,
        destinationAccountId: acc2.id,
        amountCents: 30_000,
        occurredOn: '2026-12-01',
        description: 'Reserva mensal',
      },
    });
    expect(transferRes.statusCode).toBe(201);
    const transfer = transferRes.json() as {
      transferGroupId: string;
      outgoing: { id: string };
      incoming: { id: string };
    };

    // Saldos atualizados: acc1 = 70000, acc2 = 50000
    const acc1After = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/accounts/${acc1.id}`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as { balanceCents: number };
    const acc2After = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/accounts/${acc2.id}`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as { balanceCents: number };
    expect(acc1After.balanceCents).toBe(70_000);
    expect(acc2After.balanceCents).toBe(50_000);

    // Transferência NÃO infla o resumo do período
    const summaryAfterTransfer = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/transactions/summary?from=2026-12-01&to=2026-12-31',
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as { settled: { incomeCents: number; expenseCents: number } };
    expect(summaryAfterTransfer.settled.incomeCents).toBe(0);
    expect(summaryAfterTransfer.settled.expenseCents).toBe(0);

    // Editar apenas uma perna da transferência -> 400
    const editLeg = await app.inject({
      method: 'PATCH',
      url: `/api/v1/transactions/${transfer.outgoing.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { amountCents: 10_000 },
    });
    expect(editLeg.statusCode).toBe(400);

    // Deletar uma perna estorna ambas as pernas -> saldos voltam a 100000 e 20000
    const delTransfer = await app.inject({
      method: 'DELETE',
      url: `/api/v1/transactions/${transfer.outgoing.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(delTransfer.statusCode).toBe(204);

    const acc1Reverted = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/accounts/${acc1.id}`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as { balanceCents: number };
    expect(acc1Reverted.balanceCents).toBe(100_000);

    // 3. Orçamentos mensais (Budgets)
    const badBudget = await app.inject({
      method: 'POST',
      url: '/api/v1/budgets',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { categoryId: incomeCat.id, month: 12, year: 2026, limitAmountCents: 50_000 },
    });
    expect(badBudget.statusCode).toBe(400);

    const budgetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/budgets',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { categoryId: expenseCat.id, month: 12, year: 2026, limitAmountCents: 50_000 },
    });
    expect(budgetRes.statusCode).toBe(201);
    const budget = budgetRes.json() as { id: string; status: string };
    expect(budget.status).toBe('OK');

    // Duplicidade -> 409
    const dupBudget = await app.inject({
      method: 'POST',
      url: '/api/v1/budgets',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { categoryId: expenseCat.id, month: 12, year: 2026, limitAmountCents: 60_000 },
    });
    expect(dupBudget.statusCode).toBe(409);

    // Gasto de 40000 -> WARNING (80%)
    await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: acc1.id,
        categoryId: expenseCat.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 40_000,
        occurredOn: '2026-12-05',
        description: 'Compras mês',
      },
    });

    const listBudgetsWarning = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/budgets?month=12&year=2026',
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as Array<{ spentCents: number; usagePercent: number; status: string }>;
    expect(listBudgetsWarning[0]?.spentCents).toBe(40_000);
    expect(listBudgetsWarning[0]?.usagePercent).toBe(80);
    expect(listBudgetsWarning[0]?.status).toBe('WARNING');

    // Gasto adicional de 15000 -> EXCEEDED (110%)
    await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: acc1.id,
        categoryId: expenseCat.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 15_000,
        occurredOn: '2026-12-10',
        description: 'Gasto extra',
      },
    });

    const listBudgetsExceeded = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/budgets?month=12&year=2026',
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json() as Array<{ spentCents: number; remainingCents: number; status: string }>;
    expect(listBudgetsExceeded[0]?.spentCents).toBe(55_000);
    expect(listBudgetsExceeded[0]?.remainingCents).toBe(-5_000);
    expect(listBudgetsExceeded[0]?.status).toBe('EXCEEDED');

    // User B não acessa orçamento de User A -> 404
    const bDelBudget = await app.inject({
      method: 'DELETE',
      url: `/api/v1/budgets/${budget.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bDelBudget.statusCode).toBe(404);

    // 4. Metas financeiras (Goals) + aporte
    const goalRes = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        name: 'Fundo de Emergência',
        targetAmountCents: 100_000,
        currentAmountCents: 25_000,
        deadline: '2027-06-30',
      },
    });
    expect(goalRes.statusCode).toBe(201);
    const goal = goalRes.json() as { id: string; progressPercent: number; status: string };
    expect(goal.progressPercent).toBe(25);
    expect(goal.status).toBe('IN_PROGRESS');

    const contribRes = await app.inject({
      method: 'POST',
      url: `/api/v1/goals/${goal.id}/contribute`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { amountCents: 75_000 },
    });
    expect(contribRes.statusCode).toBe(200);
    const goalDone = contribRes.json() as {
      currentAmountCents: number;
      remainingCents: number;
      progressPercent: number;
      status: string;
    };
    expect(goalDone.currentAmountCents).toBe(100_000);
    expect(goalDone.remainingCents).toBe(0);
    expect(goalDone.progressPercent).toBe(100);
    expect(goalDone.status).toBe('COMPLETED');

    // User B não acessa meta de User A -> 404
    const bGetGoal = await app.inject({
      method: 'GET',
      url: `/api/v1/goals/${goal.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bGetGoal.statusCode).toBe(404);

    // 5. Transações Recorrentes (Recurring) + materialização
    const recRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recurring-transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: acc1.id,
        categoryId: expenseCat.id,
        type: 'EXPENSE',
        amountCents: 9_900,
        description: 'Assinatura Mensal',
        frequency: 'MONTHLY',
        startDate: '2026-01-31',
        endDate: '2026-02-28',
      },
    });
    expect(recRes.statusCode).toBe(201);
    const rec = recRes.json() as { id: string; nextRunDate: string; isActive: boolean };
    expect(rec.nextRunDate).toBe('2026-01-31');
    expect(rec.isActive).toBe(true);

    // 1ª materialização: gera 2026-01-31, avança para 2026-02-28 (ativa)
    const mat1Res = await app.inject({
      method: 'POST',
      url: `/api/v1/recurring-transactions/${rec.id}/materialize`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { status: 'PENDING' },
    });
    expect(mat1Res.statusCode).toBe(201);
    const mat1 = mat1Res.json() as {
      recurring: { nextRunDate: string; isActive: boolean };
      transaction: { occurredOn: string; status: string };
    };
    expect(mat1.transaction.occurredOn).toBe('2026-01-31');
    expect(mat1.transaction.status).toBe('PENDING');
    expect(mat1.recurring.nextRunDate).toBe('2026-02-28');
    expect(mat1.recurring.isActive).toBe(true);

    // 2ª materialização: gera 2026-02-28, avança para 2026-03-28 (> endDate) -> desativa automaticamente!
    const mat2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/recurring-transactions/${rec.id}/materialize`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { status: 'SETTLED' },
    });
    expect(mat2Res.statusCode).toBe(201);
    const mat2 = mat2Res.json() as {
      recurring: { nextRunDate: string; isActive: boolean };
      transaction: { occurredOn: string };
    };
    expect(mat2.transaction.occurredOn).toBe('2026-02-28');
    expect(mat2.recurring.nextRunDate).toBe('2026-03-28');
    expect(mat2.recurring.isActive).toBe(false);
  });
});
