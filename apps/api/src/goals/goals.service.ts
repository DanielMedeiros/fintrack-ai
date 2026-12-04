import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { FinancialGoal, GoalStatus } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { fromDateOnly, toDateOnly } from '../common/utils/dates';
import { MAX_AMOUNT_CENTS } from '../common/utils/money';
import { PrismaService } from '../database/prisma.service';
import type { ContributeGoalDto, CreateGoalDto, UpdateGoalDto } from './goals.schemas';

export interface GoalResponse extends Omit<FinancialGoal, 'deadline'> {
  deadline: string | null;
  remainingCents: number;
  progressPercent: number;
}

@Injectable()
export class GoalsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(userId: string, status?: GoalStatus): Promise<GoalResponse[]> {
    const goals = await this.prisma.financialGoal.findMany({
      where: {
        userId,
        ...(status ? { status } : {}),
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    return goals.map((g) => this.serialize(g));
  }

  async get(userId: string, id: string): Promise<GoalResponse> {
    const goal = await this.prisma.financialGoal.findFirst({
      where: { id, userId },
    });

    if (!goal) {
      throw new NotFoundException('Meta financeira não encontrada');
    }

    return this.serialize(goal);
  }

  async create(userId: string, dto: CreateGoalDto): Promise<GoalResponse> {
    const status: GoalStatus =
      dto.currentAmountCents >= dto.targetAmountCents ? 'COMPLETED' : 'IN_PROGRESS';

    const goal = await this.prisma.financialGoal.create({
      data: {
        userId,
        name: dto.name,
        targetAmountCents: dto.targetAmountCents,
        currentAmountCents: dto.currentAmountCents,
        currency: dto.currency,
        status,
        deadline: dto.deadline ? fromDateOnly(dto.deadline) : null,
      },
    });

    await this.audit.record({
      userId,
      action: 'goal.created',
      entity: 'FinancialGoal',
      entityId: goal.id,
      metadata: {
        targetAmountCents: goal.targetAmountCents,
        currentAmountCents: goal.currentAmountCents,
        status: goal.status,
      },
    });

    return this.serialize(goal);
  }

  async update(userId: string, id: string, dto: UpdateGoalDto): Promise<GoalResponse> {
    const existing = await this.prisma.financialGoal.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Meta financeira não encontrada');
    }

    const nextTarget = dto.targetAmountCents ?? existing.targetAmountCents;
    let nextStatus = dto.status ?? existing.status;
    if (dto.status === undefined && existing.currentAmountCents >= nextTarget) {
      nextStatus = 'COMPLETED';
    }

    const updated = await this.prisma.financialGoal.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.targetAmountCents !== undefined
          ? { targetAmountCents: dto.targetAmountCents }
          : {}),
        status: nextStatus,
        ...(dto.deadline !== undefined
          ? { deadline: dto.deadline ? fromDateOnly(dto.deadline) : null }
          : {}),
      },
    });

    await this.audit.record({
      userId,
      action: 'goal.updated',
      entity: 'FinancialGoal',
      entityId: existing.id,
      metadata: { updatedFields: Object.keys(dto), status: updated.status },
    });

    return this.serialize(updated);
  }

  async contribute(userId: string, id: string, dto: ContributeGoalDto): Promise<GoalResponse> {
    const existing = await this.prisma.financialGoal.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Meta financeira não encontrada');
    }

    const nextAmount = existing.currentAmountCents + dto.amountCents;
    if (nextAmount > MAX_AMOUNT_CENTS) {
      throw new BadRequestException('O valor acumulado ultrapassa o limite máximo permitido');
    }

    const nextStatus: GoalStatus =
      nextAmount >= existing.targetAmountCents ? 'COMPLETED' : existing.status;

    const updated = await this.prisma.financialGoal.update({
      where: { id: existing.id },
      data: {
        currentAmountCents: nextAmount,
        status: nextStatus,
      },
    });

    await this.audit.record({
      userId,
      action: 'goal.contributed',
      entity: 'FinancialGoal',
      entityId: existing.id,
      metadata: {
        amountCents: dto.amountCents,
        currentAmountCents: updated.currentAmountCents,
        status: updated.status,
      },
    });

    return this.serialize(updated);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.financialGoal.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Meta financeira não encontrada');
    }

    await this.prisma.financialGoal.delete({ where: { id: existing.id } });

    await this.audit.record({
      userId,
      action: 'goal.deleted',
      entity: 'FinancialGoal',
      entityId: existing.id,
    });
  }

  private serialize(goal: FinancialGoal): GoalResponse {
    const remainingCents = Math.max(0, goal.targetAmountCents - goal.currentAmountCents);
    const progressPercent = Math.min(
      100,
      Math.round((goal.currentAmountCents / goal.targetAmountCents) * 100),
    );

    return {
      ...goal,
      deadline: goal.deadline ? toDateOnly(goal.deadline) : null,
      remainingCents,
      progressPercent,
    };
  }
}
