import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { RecurringTransaction, Transaction, TransactionType } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { advanceRecurrenceDate, fromDateOnly, toDateOnly } from '../common/utils/dates';
import { PrismaService } from '../database/prisma.service';
import type {
  CreateRecurringDto,
  MaterializeRecurringDto,
  UpdateRecurringDto,
} from './recurring.schemas';

export interface RecurringResponse extends Omit<
  RecurringTransaction,
  'startDate' | 'endDate' | 'nextRunDate'
> {
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
}

export interface MaterializeResponse {
  recurring: RecurringResponse;
  transaction: Omit<Transaction, 'occurredOn'> & { occurredOn: string };
}

@Injectable()
export class RecurringService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<RecurringResponse[]> {
    const items = await this.prisma.recurringTransaction.findMany({
      where: { userId, isActive: true },
      orderBy: [{ nextRunDate: 'asc' }, { createdAt: 'asc' }],
    });

    return items.map((item) => this.serialize(item));
  }

  async create(userId: string, dto: CreateRecurringDto): Promise<RecurringResponse> {
    await this.assertReferences(userId, dto.accountId, dto.categoryId, dto.type);

    const startDate = fromDateOnly(dto.startDate);
    const endDate = dto.endDate ? fromDateOnly(dto.endDate) : null;

    const created = await this.prisma.recurringTransaction.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        type: dto.type,
        amountCents: dto.amountCents,
        description: dto.description,
        frequency: dto.frequency,
        startDate,
        endDate,
        nextRunDate: startDate,
        isActive: true,
      },
    });

    await this.audit.record({
      userId,
      action: 'recurring.created',
      entity: 'RecurringTransaction',
      entityId: created.id,
      metadata: {
        type: created.type,
        amountCents: created.amountCents,
        frequency: created.frequency,
        startDate: dto.startDate,
      },
    });

    return this.serialize(created);
  }

  async update(userId: string, id: string, dto: UpdateRecurringDto): Promise<RecurringResponse> {
    const existing = await this.prisma.recurringTransaction.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Transação recorrente não encontrada');
    }

    if (dto.endDate) {
      const parsedEnd = fromDateOnly(dto.endDate);
      if (parsedEnd < existing.startDate) {
        throw new BadRequestException('A data final não pode ser anterior à data inicial');
      }
    }

    const updated = await this.prisma.recurringTransaction.update({
      where: { id: existing.id },
      data: {
        ...(dto.amountCents !== undefined ? { amountCents: dto.amountCents } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? fromDateOnly(dto.endDate) : null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.record({
      userId,
      action: 'recurring.updated',
      entity: 'RecurringTransaction',
      entityId: existing.id,
      metadata: {
        updatedFields: Object.keys(dto).filter((k) => k !== 'description'),
        isActive: updated.isActive,
      },
    });

    return this.serialize(updated);
  }

  async deactivate(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.recurringTransaction.findFirst({
      where: { id, userId, isActive: true },
    });

    if (!existing) {
      throw new NotFoundException('Transação recorrente não encontrada');
    }

    await this.prisma.recurringTransaction.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    await this.audit.record({
      userId,
      action: 'recurring.deactivated',
      entity: 'RecurringTransaction',
      entityId: existing.id,
    });
  }

  async materialize(
    userId: string,
    id: string,
    dto: MaterializeRecurringDto,
  ): Promise<MaterializeResponse> {
    const existing = await this.prisma.recurringTransaction.findFirst({
      where: { id, userId, isActive: true },
    });

    if (!existing) {
      throw new NotFoundException('Transação recorrente ativa não encontrada');
    }

    await this.assertReferences(userId, existing.accountId, existing.categoryId, existing.type);

    const occurredOn = existing.nextRunDate;
    const nextDate = advanceRecurrenceDate(occurredOn, existing.frequency);
    const shouldStayActive = !existing.endDate || nextDate <= existing.endDate;

    const [transaction, updatedRecurring] = await this.prisma.$transaction([
      this.prisma.transaction.create({
        data: {
          userId,
          accountId: existing.accountId,
          categoryId: existing.categoryId,
          type: existing.type,
          status: dto.status,
          amountCents: existing.amountCents,
          occurredOn,
          description: existing.description,
        },
      }),
      this.prisma.recurringTransaction.update({
        where: { id: existing.id },
        data: {
          nextRunDate: nextDate,
          isActive: shouldStayActive,
        },
      }),
    ]);

    await this.audit.record({
      userId,
      action: 'recurring.materialized',
      entity: 'RecurringTransaction',
      entityId: existing.id,
      metadata: {
        transactionId: transaction.id,
        occurredOn: toDateOnly(occurredOn),
        nextRunDate: toDateOnly(nextDate),
        isActive: shouldStayActive,
      },
    });

    return {
      recurring: this.serialize(updatedRecurring),
      transaction: {
        ...transaction,
        occurredOn: toDateOnly(transaction.occurredOn),
      },
    };
  }

  private async assertReferences(
    userId: string,
    accountId: string,
    categoryId: string,
    type: TransactionType,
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

    if (category.type !== type) {
      throw new BadRequestException(
        `Categoria do tipo ${category.type} não pode ser usada em recorrência do tipo ${type}`,
      );
    }
  }

  private serialize(item: RecurringTransaction): RecurringResponse {
    return {
      ...item,
      startDate: toDateOnly(item.startDate),
      endDate: item.endDate ? toDateOnly(item.endDate) : null,
      nextRunDate: toDateOnly(item.nextRunDate),
    };
  }
}
