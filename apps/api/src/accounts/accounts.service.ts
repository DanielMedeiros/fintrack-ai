import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { FinancialAccount } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { calculateBalance } from '../common/utils/money';
import { PrismaService } from '../database/prisma.service';
import type { CreateAccountDto, UpdateAccountDto } from './accounts.schemas';

export interface AccountWithBalance extends FinancialAccount {
  balanceCents: number;
}

@Injectable()
export class AccountsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<AccountWithBalance[]> {
    const accounts = await this.prisma.financialAccount.findMany({
      where: { userId, archivedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    });

    if (accounts.length === 0) {
      return [];
    }

    const accountIds = accounts.map((a) => a.id);
    const grouped = await this.prisma.transaction.groupBy({
      by: ['accountId', 'type'],
      where: {
        userId,
        accountId: { in: accountIds },
        status: 'SETTLED',
        deletedAt: null,
      },
      _sum: { amountCents: true },
    });

    const totals = new Map<string, { income: number; expense: number }>();
    for (const row of grouped) {
      const current = totals.get(row.accountId) ?? { income: 0, expense: 0 };
      const sum = row._sum.amountCents ?? 0;
      if (row.type === 'INCOME') {
        current.income += sum;
      } else {
        current.expense += sum;
      }
      totals.set(row.accountId, current);
    }

    return accounts.map((account) => {
      const accTotals = totals.get(account.id) ?? { income: 0, expense: 0 };
      return {
        ...account,
        balanceCents: calculateBalance(
          account.initialBalanceCents,
          accTotals.income,
          accTotals.expense,
        ),
      };
    });
  }

  async get(userId: string, id: string): Promise<AccountWithBalance> {
    const account = await this.prisma.financialAccount.findFirst({
      where: { id, userId, archivedAt: null },
    });

    if (!account) {
      throw new NotFoundException('Conta financeira não encontrada');
    }

    const grouped = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: {
        userId,
        accountId: account.id,
        status: 'SETTLED',
        deletedAt: null,
      },
      _sum: { amountCents: true },
    });

    let income = 0;
    let expense = 0;
    for (const row of grouped) {
      const sum = row._sum.amountCents ?? 0;
      if (row.type === 'INCOME') {
        income += sum;
      } else {
        expense += sum;
      }
    }

    return {
      ...account,
      balanceCents: calculateBalance(account.initialBalanceCents, income, expense),
    };
  }

  async create(userId: string, dto: CreateAccountDto): Promise<AccountWithBalance> {
    const account = await this.prisma.financialAccount.create({
      data: {
        userId,
        name: dto.name,
        type: dto.type,
        initialBalanceCents: dto.initialBalanceCents,
      },
    });

    await this.audit.record({
      userId,
      action: 'account.created',
      entity: 'FinancialAccount',
      entityId: account.id,
      metadata: {
        type: account.type,
        initialBalanceCents: account.initialBalanceCents,
      },
    });

    return {
      ...account,
      balanceCents: account.initialBalanceCents,
    };
  }

  async update(userId: string, id: string, dto: UpdateAccountDto): Promise<AccountWithBalance> {
    const existing = await this.prisma.financialAccount.findFirst({
      where: { id, userId, archivedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Conta financeira não encontrada');
    }

    await this.prisma.financialAccount.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.initialBalanceCents !== undefined
          ? { initialBalanceCents: dto.initialBalanceCents }
          : {}),
      },
    });

    await this.audit.record({
      userId,
      action: 'account.updated',
      entity: 'FinancialAccount',
      entityId: existing.id,
      metadata: {
        updatedFields: Object.keys(dto),
      },
    });

    return this.get(userId, existing.id);
  }

  async archive(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.financialAccount.findFirst({
      where: { id, userId, archivedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Conta financeira não encontrada');
    }

    await this.prisma.financialAccount.update({
      where: { id: existing.id },
      data: { archivedAt: new Date() },
    });

    await this.audit.record({
      userId,
      action: 'account.archived',
      entity: 'FinancialAccount',
      entityId: existing.id,
    });
  }
}
