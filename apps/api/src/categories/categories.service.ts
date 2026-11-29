import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type Category, type CategoryType, Prisma } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';
import type { CreateCategoryDto, UpdateCategoryDto } from './categories.schemas';
import { DEFAULT_CATEGORIES } from './default-categories';

@Injectable()
export class CategoriesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async ensureDefaults(userId: string): Promise<void> {
    const existingCount = await this.prisma.category.count({
      where: { userId },
    });

    if (existingCount > 0) {
      return;
    }

    await this.prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((cat) => ({
        userId,
        name: cat.name,
        type: cat.type,
        color: cat.color,
        icon: cat.icon,
        isDefault: true,
      })),
      skipDuplicates: true,
    });
  }

  async list(userId: string, type?: CategoryType): Promise<Category[]> {
    await this.ensureDefaults(userId);

    return this.prisma.category.findMany({
      where: {
        userId,
        archivedAt: null,
        ...(type ? { type } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, dto: CreateCategoryDto): Promise<Category> {
    try {
      const category = await this.prisma.category.create({
        data: {
          userId,
          name: dto.name,
          type: dto.type,
          color: dto.color,
          icon: dto.icon,
          isDefault: false,
        },
      });

      await this.audit.record({
        userId,
        action: 'category.created',
        entity: 'Category',
        entityId: category.id,
        metadata: { type: category.type },
      });

      return category;
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Já existe uma categoria com este nome e tipo');
      }
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateCategoryDto): Promise<Category> {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId, archivedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Categoria não encontrada');
    }

    try {
      const updated = await this.prisma.category.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.color !== undefined ? { color: dto.color } : {}),
          ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        },
      });

      await this.audit.record({
        userId,
        action: 'category.updated',
        entity: 'Category',
        entityId: existing.id,
        metadata: { updatedFields: Object.keys(dto) },
      });

      return updated;
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Já existe uma categoria com este nome e tipo');
      }
      throw error;
    }
  }

  async archive(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId, archivedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Categoria não encontrada');
    }

    await this.prisma.category.update({
      where: { id: existing.id },
      data: { archivedAt: new Date() },
    });

    await this.audit.record({
      userId,
      action: 'category.archived',
      entity: 'Category',
      entityId: existing.id,
    });
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
