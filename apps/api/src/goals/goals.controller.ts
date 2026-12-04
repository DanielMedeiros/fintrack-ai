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
  type ContributeGoalDto,
  contributeGoalSchema,
  type CreateGoalDto,
  createGoalSchema,
  type ListGoalsQuery,
  listGoalsQuerySchema,
  type UpdateGoalDto,
  updateGoalSchema,
} from './goals.schemas';
import { type GoalResponse, GoalsService } from './goals.service';

@ApiTags('goals')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('goals')
export class GoalsController {
  constructor(@Inject(GoalsService) private readonly goalsService: GoalsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista metas financeiras do usuário com progresso calculado' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listGoalsQuerySchema)) query: ListGoalsQuery,
  ): Promise<GoalResponse[]> {
    return this.goalsService.list(user.id, query.status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalha uma meta financeira do usuário' })
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<GoalResponse> {
    return this.goalsService.get(user.id, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma nova meta financeira' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createGoalSchema)) dto: CreateGoalDto,
  ): Promise<GoalResponse> {
    return this.goalsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza dados ou status de uma meta financeira' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateGoalSchema)) dto: UpdateGoalDto,
  ): Promise<GoalResponse> {
    return this.goalsService.update(user.id, id, dto);
  }

  @Post(':id/contribute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Registra um aporte em centavos na meta (conclui ao atingir alvo)' })
  contribute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(contributeGoalSchema)) dto: ContributeGoalDto,
  ): Promise<GoalResponse> {
    return this.goalsService.contribute(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove uma meta financeira do usuário' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.goalsService.remove(user.id, id);
  }
}
