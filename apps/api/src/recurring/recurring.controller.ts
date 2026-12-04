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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type CreateRecurringDto,
  createRecurringSchema,
  type MaterializeRecurringDto,
  materializeRecurringSchema,
  type UpdateRecurringDto,
  updateRecurringSchema,
} from './recurring.schemas';
import {
  type MaterializeResponse,
  type RecurringResponse,
  RecurringService,
} from './recurring.service';

@ApiTags('recurring-transactions')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('recurring-transactions')
export class RecurringController {
  constructor(@Inject(RecurringService) private readonly recurringService: RecurringService) {}

  @Get()
  @ApiOperation({ summary: 'Lista transações recorrentes ativas do usuário' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<RecurringResponse[]> {
    return this.recurringService.list(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma nova regra de transação recorrente' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRecurringSchema)) dto: CreateRecurringDto,
  ): Promise<RecurringResponse> {
    return this.recurringService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza ou pausa/retoma uma transação recorrente' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateRecurringSchema)) dto: UpdateRecurringDto,
  ): Promise<RecurringResponse> {
    return this.recurringService.update(user.id, id, dto);
  }

  @Post(':id/materialize')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Materializa o próximo lançamento da recorrência e avança nextRunDate atomicamente',
  })
  materialize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(materializeRecurringSchema)) dto: MaterializeRecurringDto,
  ): Promise<MaterializeResponse> {
    return this.recurringService.materialize(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Desativa uma transação recorrente' })
  async deactivate(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.recurringService.deactivate(user.id, id);
  }
}
