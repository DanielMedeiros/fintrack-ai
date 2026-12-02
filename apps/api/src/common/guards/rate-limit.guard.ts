import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const RATE_LIMIT_KEY = 'fintrack:rate_limit';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  keyPrefix?: string;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface RequestLike {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
}

/**
 * Guard de Rate Limiting por janela fixa (in-memory por instância).
 * Protege endpoints sensíveis (login, registro, recuperação de senha) contra brute-force.
 * Em ambiente multi-instância horizontal, substituir o store Map por Redis INCR/EXPIRE.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly store = new Map<string, RateLimitBucket>();

  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestLike>();
    const clientIp = this.extractClientIp(request);
    const key = `${options.keyPrefix ?? request.url ?? 'default'}:${clientIp}`;

    const now = Date.now();
    this.evictExpired(now);

    const bucket = this.store.get(key);
    if (!bucket || now >= bucket.resetAt) {
      this.store.set(key, { count: 1, resetAt: now + options.windowMs });
      return true;
    }

    if (bucket.count >= options.limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: `Muitas tentativas. Tente novamente em ${retryAfterSeconds} segundos.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    bucket.count += 1;
    return true;
  }

  reset(): void {
    this.store.clear();
  }

  private extractClientIp(request: RequestLike): string {
    const forwarded = request.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0]!.trim();
    }
    return request.ip ?? 'unknown';
  }

  private evictExpired(now: number): void {
    if (this.store.size < 1000) {
      return;
    }
    for (const [k, bucket] of this.store.entries()) {
      if (now >= bucket.resetAt) {
        this.store.delete(k);
      }
    }
  }
}
