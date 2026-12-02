import { type ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { RateLimitGuard, type RateLimitOptions } from './rate-limit.guard';

function createContext(ip = '127.0.0.1'): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ ip, url: '/api/v1/auth/login', headers: {} }),
    }),
  } as unknown as ExecutionContext;
}

describe('RateLimitGuard', () => {
  it('permite requisições até o limite e bloqueia com 429 ao exceder', () => {
    const options: RateLimitOptions = { limit: 2, windowMs: 60_000, keyPrefix: 'test:login' };
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(options),
    } as unknown as Reflector;

    const guard = new RateLimitGuard(reflector);
    const ctx = createContext('10.0.0.1');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);

    try {
      guard.canActivate(ctx);
      expect.fail('Deveria lançar HttpException 429');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Outro IP não é afetado
    expect(guard.canActivate(createContext('10.0.0.2'))).toBe(true);
  });
});
