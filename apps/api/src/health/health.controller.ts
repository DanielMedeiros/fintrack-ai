import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { HealthCheckResponse } from '@fintrack/contracts';
import Redis from 'ioredis';
import { PrismaService } from '../database/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController implements OnModuleDestroy {
  private readonly logger = new Logger(HealthController.name);
  private readonly redis: Redis;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    const redisUrl = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
    this.redis = new Redis(redisUrl, {
      lazyConnect: true,
      enableReadyCheck: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
    });
    this.redis.on('error', (err) => {
      this.logger.warn(`Redis client error: ${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis.status !== 'end') {
      await this.redis.quit().catch(() => {
        this.redis.disconnect();
      });
    }
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifica prontidão da API (PostgreSQL e Redis)' })
  @ApiResponse({ status: 200, description: 'API e dependências saudáveis' })
  @ApiResponse({ status: 503, description: 'Uma ou mais dependências indisponíveis' })
  async check(): Promise<HealthCheckResponse> {
    const [dbCheck, redisCheck] = await Promise.all([this.checkDatabase(), this.checkRedis()]);

    const isHealthy = dbCheck.status === 'up' && redisCheck.status === 'up';

    if (!isHealthy) {
      this.logger.warn('Health check failed', { database: dbCheck, redis: redisCheck });
      throw new ServiceUnavailableException({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'Service Unavailable',
        message: 'One or more dependencies are unavailable',
        timestamp: new Date().toISOString(),
        checks: { database: dbCheck, redis: redisCheck },
      });
    }

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env['npm_package_version'] ?? '0.1.0',
      checks: {
        database: dbCheck,
        redis: redisCheck,
      },
    };
  }

  private async checkDatabase(): Promise<{ status: 'up' | 'down'; latencyMs?: number }> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (err) {
      this.logger.error(
        'Database health check failed',
        err instanceof Error ? err.message : String(err),
      );
      return { status: 'down' };
    }
  }

  private async checkRedis(): Promise<{ status: 'up' | 'down'; latencyMs?: number }> {
    const start = Date.now();
    try {
      if (
        this.redis.status === 'wait' ||
        this.redis.status === 'close' ||
        this.redis.status === 'end'
      ) {
        await this.redis.connect();
      }
      const pong = await this.redis.ping();
      return pong === 'PONG' ? { status: 'up', latencyMs: Date.now() - start } : { status: 'down' };
    } catch (err) {
      this.logger.error(
        'Redis health check failed',
        err instanceof Error ? err.message : String(err),
      );
      return { status: 'down' };
    }
  }
}
