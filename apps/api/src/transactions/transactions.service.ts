import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Transaction, TransactionType } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { fromDateOnly, toDateOnly } from '../common/utils/dates';
import { PrismaService } from '../database/prisma.service';
import type {
  CreateTransactionDto,
  ListTransactionsQuery,
  SummaryQuery,
  UpdateTransactionDto,
} from './transactions.schemas';

export interface TransactionResponse extends Omit<Transaction, 'occurredOn'> {
  occurredOn: string;
}

export interface PaginatedTransactionsResponse {
  items: TransactionResponse[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TransactionsSummaryResponse {
  settled: {
    incomeCents: number;
    expenseCents: number;
    resultCents: number;
  };
  pending: {
    incomeCents: number;
    expenseCents: number;
  };
}

@Injectable()
export class TransactionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async create(userId: string, dto: CreateTransactionDto): Promise<TransactionResponse> {
    await this.assertReferences(userId, dto.accountId, dto.categoryId, dto.type);

    const transaction = await this.prisma.transaction.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        type: dto.type,
        status: dto.status,
        amountCents: dto.amountCents,
        occurredOn: fromDateOnly(dto.occurredOn),
        description: dto.description,
      },
    });

    await this.audit.record({
      userId,
      action: 'transaction.created',
      entity: 'Transaction',
      entityId: transaction.id,
      metadata: {
        accountId: transaction.accountId,
        categoryId: transaction.categoryId,
        type: transaction.type,
        status: transaction.status,
        amountCents: transaction.amountCents,
        occurredOn: dto.occurredOn,
      },
    });

    return this.serialize(transaction);
  }

  async list(userId: string, query: ListTransactionsQuery): Promise<PaginatedTransactionsResponse> {
    const where = this.buildWhere(userId, query);
    const skip = (query.page - 1) * query.pageSize;

    const [rows, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.serialize(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async get(userId: string, id: string): Promise<TransactionResponse> {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!transaction) {
      throw new NotFoundException('Transação não encontrada');
    }

    return this.serialize(transaction);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Transação não encontrada');
    }

    const nextAccountId = dto.accountId ?? existing.accountId;
    const nextCategoryId = dto.categoryId ?? existing.categoryId;
    const nextType = dto.type ?? existing.type;

    await this.assertReferences(userId, nextAccountId, nextCategoryId, nextType);

    const updated = await this.prisma.transaction.update({
      where: { id: existing.id },
      data: {
        ...(dto.accountId !== undefined ? { accountId: dto.accountId } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.amountCents !== undefined ? { amountCents: dto.amountCents } : {}),
        ...(dto.occurredOn !== undefined ? { occurredOn: fromDateOnly(dto.occurredOn) } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });

    await this.audit.record({
      userId,
      action: 'transaction.updated',
      entity: 'Transaction',
      entityId: existing.id,
      metadata: {
        updatedFields: Object.keys(dto).filter((k) => k !== 'description'),
        type: updated.type,
        status: updated.status,
        amountCents: updated.amountCents,
      },
    });

    return this.serialize(updated);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Transação não encontrada');
    }

    await this.prisma.transaction.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await this.audit.record({
      userId,
      action: 'transaction.deleted',
      entity: 'Transaction',
      entityId: existing.id,
      metadata: {
        type: existing.type,
        status: existing.status,
        amountCents: existing.amountCents,
      },
    });
  }

  async summary(userId: string, query: SummaryQuery): Promise<TransactionsSummaryResponse> {
    const where = this.buildWhere(userId, query);

    const grouped = await this.prisma.transaction.groupBy({
      by: ['type', 'status'],
      where,
      _sum: { amountCents: true },
    });

    let settledIncome = 0;
    let settledExpense = 0;
    let pendingIncome = 0;
    let pendingExpense = 0;

    for (const row of grouped) {
      const sum = row._sum.amountCents ?? 0;
      if (row.status === 'SETTLED') {
        if (row.type === 'INCOME') settledIncome += sum;
        else settledExpense += sum;
      } else {
        if (row.type === 'INCOME') pendingIncome += sum;
        else pendingExpense += sum;
      }
    }

    return {
      settled: {
        incomeCents: settledIncome,
        expenseCents: settledExpense,
        resultCents: settledIncome - settledExpense,
      },
      pending: {
        incomeCents: pendingIncome,
        expenseCents: pendingExpense,
      },
    };
  }

  private async assertReferences(
    userId: string,
    accountId: string,
    categoryId: string,
    transactionType: TransactionType,
  ): Promise<void> {
    const [account, category] = await Promise.all([
      this.prisma.financialAccount.findFirst({
        where: { id: accountId, userId, archivedAt: null },
        select: { id: true },
      }),
      this.prisma.category.findFirst({
        where: { id: categoryId, userId, archivedAt: null },
        select: { id: true, type: true },
      }),
    ]);

    if (!account) {
      throw new BadRequestException('Conta financeira inválida ou arquivada');
    }

    if (!category) {
      throw new BadRequestException('Categoria inválida ou arquivada');
    }

    if (category.type !== transactionType) {
      throw new BadRequestException(
        `Categoria do tipo ${category.type} não pode ser usada em transação do tipo ${transactionType}`,
      );
    }
  }

  private buildWhere(userId: string, query: SummaryQuery): Prisma.TransactionWhereInput {
    const occurredOn: Prisma.DateTimeFilter = {};
    if (query.from) occurredOn.gte = fromDateOnly(query.from);
    if (query.to) occurredOn.lte = fromDateOnly(query.to);

    return {
      userId,
      deletedAt: null,
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { occurredOn } : {}),
    };
  }

  private serialize(transaction: Transaction): TransactionResponse {
    return {
      ...transaction,
      occurredOn: toDateOnly(transaction.occurredOn),
    };
  }
}
