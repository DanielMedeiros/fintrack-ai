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
  type CreateTransactionDto,
  createTransactionSchema,
  type CreateTransferDto,
  createTransferSchema,
  type ListTransactionsQuery,
  listTransactionsQuerySchema,
  type SummaryQuery,
  summaryQuerySchema,
  type UpdateTransactionDto,
  updateTransactionSchema,
} from './transactions.schemas';
import {
  type PaginatedTransactionsResponse,
  type TransactionResponse,
  TransactionsService,
  type TransactionsSummaryResponse,
  type TransferResponse,
} from './transactions.service';

@ApiTags('transactions')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(
    @Inject(TransactionsService) private readonly transactionsService: TransactionsService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'Resumo financeiro (realizado vs. pendente) com filtros por período' })
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(summaryQuerySchema)) query: SummaryQuery,
  ): Promise<TransactionsSummaryResponse> {
    return this.transactionsService.summary(user.id, query);
  }

  @Get()
  @ApiOperation({ summary: 'Lista transações paginadas do usuário com filtros' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listTransactionsQuerySchema)) query: ListTransactionsQuery,
  ): Promise<PaginatedTransactionsResponse> {
    return this.transactionsService.list(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtém uma transação ativa do usuário' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<TransactionResponse> {
    return this.transactionsService.get(user.id, id);
  }

  @Post('transfers')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Realiza uma transferência atômica entre duas contas do usuário' })
  createTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTransferSchema)) dto: CreateTransferDto,
  ): Promise<TransferResponse> {
    return this.transactionsService.createTransfer(user.id, dto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma nova transação (receita ou despesa)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTransactionSchema)) dto: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    return this.transactionsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza uma transação ativa do usuário' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTransactionSchema)) dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    return this.transactionsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui uma transação via soft delete (deletedAt)' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.transactionsService.remove(user.id, id);
  }
}
