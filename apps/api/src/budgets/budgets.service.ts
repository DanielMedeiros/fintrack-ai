import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Budget, Prisma } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';
import type { CreateBudgetDto, ListBudgetsQuery, UpdateBudgetDto } from './budgets.schemas';

export type BudgetHealthStatus = 'OK' | 'WARNING' | 'EXCEEDED';

export interface BudgetWithUsage extends Budget {
  spentCents: number;
  remainingCents: number;
  usagePercent: number;
  status: BudgetHealthStatus;
}

@Injectable()
export class BudgetsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(userId: string, query: ListBudgetsQuery): Promise<BudgetWithUsage[]> {
    const now = new Date();
    const month = query.month ?? now.getUTCMonth() + 1;
    const year = query.year ?? now.getUTCFullYear();

    const budgets = await this.prisma.budget.findMany({
      where: { userId, month, year },
      orderBy: [{ createdAt: 'asc' }],
    });

    if (budgets.length === 0) {
      return [];
    }

    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0));
    const categoryIds = budgets.map((b) => b.categoryId);

    const grouped = await this.prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        categoryId: { in: categoryIds },
        type: 'EXPENSE',
        status: 'SETTLED',
        transferGroupId: null,
        deletedAt: null,
        occurredOn: { gte: startDate, lte: endDate },
      },
      _sum: { amountCents: true },
    });

    const spentByCategory = new Map<string, number>();
    for (const row of grouped) {
      if (row.categoryId) {
        spentByCategory.set(row.categoryId, row._sum.amountCents ?? 0);
      }
    }

    return budgets.map((budget) =>
      this.withUsage(budget, spentByCategory.get(budget.categoryId) ?? 0),
    );
  }

  async create(userId: string, dto: CreateBudgetDto): Promise<BudgetWithUsage> {
    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, userId, archivedAt: null },
      select: { id: true, type: true },
    });

    if (!category) {
      throw new BadRequestException('Categoria inválida ou arquivada');
    }

    if (category.type !== 'EXPENSE') {
      throw new BadRequestException('Orçamentos só podem ser definidos para categorias de despesa');
    }

    try {
      const budget = await this.prisma.budget.create({
        data: {
          userId,
          categoryId: dto.categoryId,
          month: dto.month,
          year: dto.year,
          limitAmountCents: dto.limitAmountCents,
        },
      });

      await this.audit.record({
        userId,
        action: 'budget.created',
        entity: 'Budget',
        entityId: budget.id,
        metadata: {
          categoryId: budget.categoryId,
          month: budget.month,
          year: budget.year,
          limitAmountCents: budget.limitAmountCents,
        },
      });

      const spentCents = await this.computeSpentForBudget(
        userId,
        budget.categoryId,
        budget.month,
        budget.year,
      );
      return this.withUsage(budget, spentCents);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Já existe um orçamento para esta categoria no mês/ano informado',
        );
      }
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateBudgetDto): Promise<BudgetWithUsage> {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Orçamento não encontrado');
    }

    const updated = await this.prisma.budget.update({
      where: { id: existing.id },
      data: { limitAmountCents: dto.limitAmountCents },
    });

    await this.audit.record({
      userId,
      action: 'budget.updated',
      entity: 'Budget',
      entityId: existing.id,
      metadata: { limitAmountCents: updated.limitAmountCents },
    });

    const spentCents = await this.computeSpentForBudget(
      userId,
      updated.categoryId,
      updated.month,
      updated.year,
    );
    return this.withUsage(updated, spentCents);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Orçamento não encontrado');
    }

    await this.prisma.budget.delete({ where: { id: existing.id } });

    await this.audit.record({
      userId,
      action: 'budget.deleted',
      entity: 'Budget',
      entityId: existing.id,
    });
  }

  private async computeSpentForBudget(
    userId: string,
    categoryId: string,
    month: number,
    year: number,
  ): Promise<number> {
    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0));

    const agg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        categoryId,
        type: 'EXPENSE',
        status: 'SETTLED',
        transferGroupId: null,
        deletedAt: null,
        occurredOn: { gte: startDate, lte: endDate },
      },
      _sum: { amountCents: true },
    });

    return agg._sum.amountCents ?? 0;
  }

  private withUsage(budget: Budget, spentCents: number): BudgetWithUsage {
    const remainingCents = budget.limitAmountCents - spentCents;
    const usagePercent = Math.round((spentCents / budget.limitAmountCents) * 100);
    let status: BudgetHealthStatus = 'OK';
    if (spentCents >= budget.limitAmountCents) {
      status = 'EXCEEDED';
    } else if (usagePercent >= 80) {
      status = 'WARNING';
    }

    return {
      ...budget,
      spentCents,
      remainingCents,
      usagePercent,
      status,
    };
  }
}
