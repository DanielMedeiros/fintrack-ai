import type {
  AnnualReportResponse,
  MonthlyReportResponse,
  PeriodComparisonResponse,
  UpcomingDueResponse,
} from '@fintrack/contracts';
import { Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { type AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type AnnualReportQueryDto,
  annualReportQuerySchema,
  type ExportCsvQueryDto,
  exportCsvQuerySchema,
  type MonthlyReportQueryDto,
  monthlyReportQuerySchema,
  type PeriodComparisonQueryDto,
  periodComparisonQuerySchema,
  type UpcomingDueQueryDto,
  upcomingDueQuerySchema,
} from './reports.schemas';
import { ReportsService } from './reports.service';

interface FastifyHeaderReply {
  header(name: string, value: string): unknown;
}

@ApiTags('reports')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reportsService: ReportsService) {}

  @Get('monthly')
  @ApiOperation({
    summary: 'Relatório mensal com comparação ao mês anterior, categorias e orçamentos',
  })
  monthly(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(monthlyReportQuerySchema)) query: MonthlyReportQueryDto,
  ): Promise<MonthlyReportResponse> {
    return this.reportsService.getMonthlyReport(user.id, query);
  }

  @Get('annual')
  @ApiOperation({ summary: 'Relatório anual com evolução dos 12 meses, médias e categorias' })
  annual(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(annualReportQuerySchema)) query: AnnualReportQueryDto,
  ): Promise<AnnualReportResponse> {
    return this.reportsService.getAnnualReport(user.id, query);
  }

  @Get('comparison')
  @ApiOperation({ summary: 'Comparação financeira entre dois períodos com deltas por categoria' })
  comparison(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(periodComparisonQuerySchema)) query: PeriodComparisonQueryDto,
  ): Promise<PeriodComparisonResponse> {
    return this.reportsService.getPeriodComparison(user.id, query);
  }

  @Get('upcoming')
  @ApiOperation({
    summary: 'Próximos vencimentos (lançamentos pendentes e recorrências ativas)',
  })
  upcoming(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(upcomingDueQuerySchema)) query: UpcomingDueQueryDto,
  ): Promise<UpcomingDueResponse> {
    return this.reportsService.getUpcomingDue(user.id, query);
  }

  @Get('export/csv')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Exporta transações filtradas em CSV (RFC 4180, UTF-8 BOM e proteção anti-formula)',
  })
  async exportCsv(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(exportCsvQuerySchema)) query: ExportCsvQueryDto,
    @Res({ passthrough: true }) reply: FastifyHeaderReply,
  ): Promise<string> {
    const result = await this.reportsService.exportTransactionsCsv(user.id, query);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${result.filename}"`);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'no-store');
    return result.csv;
  }
}
