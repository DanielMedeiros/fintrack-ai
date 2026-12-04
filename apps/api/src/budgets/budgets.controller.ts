import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type CreateBudgetDto,
  createBudgetSchema,
  type ListBudgetsQuery,
  listBudgetsQuerySchema,
  type UpdateBudgetDto,
  updateBudgetSchema,
} from './budgets.schemas';
import { BudgetsService, type BudgetWithUsage } from './budgets.service';

@ApiTags('budgets')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('budgets')
export class BudgetsController {
  constructor(@Inject(BudgetsService) private readonly budgetsService: BudgetsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista orçamentos mensais do usuário com gasto real e status' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listBudgetsQuerySchema)) query: ListBudgetsQuery,
  ): Promise<BudgetWithUsage[]> {
    return this.budgetsService.list(user.id, query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Define um orçamento mensal para uma categoria de despesa' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createBudgetSchema)) dto: CreateBudgetDto,
  ): Promise<BudgetWithUsage> {
    return this.budgetsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza o limite de um orçamento mensal' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateBudgetSchema)) dto: UpdateBudgetDto,
  ): Promise<BudgetWithUsage> {
    return this.budgetsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um orçamento mensal do usuário' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.budgetsService.remove(user.id, id);
  }
}
