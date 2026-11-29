import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { signJwtToken } from '../src/common/guards/jwt-auth.guard';
import { PrismaService } from '../src/database/prisma.service';

const TEST_JWT_SECRET = 'fintrack_e2e_test_secret_at_least_32_chars';

describe('Financial Core (E2E)', () => {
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
        email: `e2e-user-a-${suffix}@fintrack.local`,
        passwordHash: 'hash_placeholder',
        fullName: 'User A',
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: `e2e-user-b-${suffix}@fintrack.local`,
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

  it('retorna 401 para requisições sem token de autenticação', async () => {
    const resAccounts = await app.inject({ method: 'GET', url: '/api/v1/accounts' });
    expect(resAccounts.statusCode).toBe(401);

    const resCategories = await app.inject({ method: 'GET', url: '/api/v1/categories' });
    expect(resCategories.statusCode).toBe(401);

    const resTransactions = await app.inject({ method: 'GET', url: '/api/v1/transactions' });
    expect(resTransactions.statusCode).toBe(401);
  });

  it('calcula saldo determinístico, resumo (SETTLED vs PENDING) e isola dados entre User A e User B', async () => {
    // 1. User A lista categorias -> cria padrões automaticamente
    const catResA = await app.inject({
      method: 'GET',
      url: '/api/v1/categories',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(catResA.statusCode).toBe(200);
    const categoriesA = catResA.json() as Array<{ id: string; name: string; type: string }>;
    expect(categoriesA.length).toBe(13);

    const incomeCategoryA = categoriesA.find((c) => c.type === 'INCOME')!;
    const expenseCategoryA = categoriesA.find((c) => c.type === 'EXPENSE')!;

    // 2. User A cria conta com saldo inicial de R$ 100,00 (10000 centavos)
    const accResA = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        name: 'Conta Principal',
        type: 'CHECKING',
        initialBalanceCents: 10_000,
      },
    });
    expect(accResA.statusCode).toBe(201);
    const accountA = accResA.json() as { id: string; balanceCents: number };
    expect(accountA.balanceCents).toBe(10_000);

    // 3. Receita SETTLED: +50000
    const txIncome = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: accountA.id,
        categoryId: incomeCategoryA.id,
        type: 'INCOME',
        status: 'SETTLED',
        amountCents: 50_000,
        occurredOn: '2026-11-10',
        description: 'Salário mensal',
      },
    });
    expect(txIncome.statusCode).toBe(201);

    // 4. Despesa SETTLED: -15000
    const txExpenseSettled = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: accountA.id,
        categoryId: expenseCategoryA.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 15_000,
        occurredOn: '2026-11-12',
        description: 'Supermercado',
      },
    });
    expect(txExpenseSettled.statusCode).toBe(201);
    const settledExpense = txExpenseSettled.json() as { id: string };

    // 5. Despesa PENDING: -8000 (não deve afetar saldo realizado)
    const txExpensePending = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: accountA.id,
        categoryId: expenseCategoryA.id,
        type: 'EXPENSE',
        status: 'PENDING',
        amountCents: 8_000,
        occurredOn: '2026-11-25',
        description: 'Conta de energia',
      },
    });
    expect(txExpensePending.statusCode).toBe(201);

    // 6. Despesa SETTLED que será excluída via soft delete: -5000
    const txToDelete = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: accountA.id,
        categoryId: expenseCategoryA.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 5_000,
        occurredOn: '2026-11-15',
        description: 'Lançamento duplicado',
      },
    });
    expect(txToDelete.statusCode).toBe(201);
    const deletedTx = txToDelete.json() as { id: string };

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/transactions/${deletedTx.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(delRes.statusCode).toBe(204);

    // 7. Verifica saldo calculado: 10000 + 50000 - 15000 = 45000
    const accGetRes = await app.inject({
      method: 'GET',
      url: `/api/v1/accounts/${accountA.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(accGetRes.statusCode).toBe(200);
    expect((accGetRes.json() as { balanceCents: number }).balanceCents).toBe(45_000);

    // 8. Verifica /transactions/summary
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/transactions/summary?from=2026-11-01&to=2026-11-30',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.json()).toEqual({
      settled: {
        incomeCents: 50_000,
        expenseCents: 15_000,
        resultCents: 35_000,
      },
      pending: {
        incomeCents: 0,
        expenseCents: 8_000,
      },
    });

    // 9. Regra: EXPENSE com categoria INCOME -> 400
    const mismatchRes = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        accountId: accountA.id,
        categoryId: incomeCategoryA.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 1_000,
        occurredOn: '2026-11-20',
        description: 'Categoria incompatível',
      },
    });
    expect(mismatchRes.statusCode).toBe(400);

    // 10. Isolamento User B vs User A
    const bGetAccountA = await app.inject({
      method: 'GET',
      url: `/api/v1/accounts/${accountA.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bGetAccountA.statusCode).toBe(404);

    const bPatchAccountA = await app.inject({
      method: 'PATCH',
      url: `/api/v1/accounts/${accountA.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { name: 'Tentativa indevida' },
    });
    expect(bPatchAccountA.statusCode).toBe(404);

    const bDeleteTxA = await app.inject({
      method: 'DELETE',
      url: `/api/v1/transactions/${settledExpense.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bDeleteTxA.statusCode).toBe(404);

    const bListTx = await app.inject({
      method: 'GET',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bListTx.statusCode).toBe(200);
    expect((bListTx.json() as { total: number }).total).toBe(0);

    // User B tenta criar transação usando accountId/categoryId de User A -> 400
    const bCrossRef = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: {
        accountId: accountA.id,
        categoryId: expenseCategoryA.id,
        type: 'EXPENSE',
        status: 'SETTLED',
        amountCents: 1_000,
        occurredOn: '2026-11-20',
        description: 'Acesso cruzado',
      },
    });
    expect(bCrossRef.statusCode).toBe(400);

    // 11. Auditoria: eventos registrados sem description no metadata
    const auditEvents = await prisma.auditEvent.findMany({
      where: { userId: userAId },
    });
    expect(auditEvents.length).toBeGreaterThanOrEqual(6);
    for (const evt of auditEvents) {
      const meta = (evt.metadata ?? {}) as Record<string, unknown>;
      expect(meta['description']).toBeUndefined();
    }
  });
});
