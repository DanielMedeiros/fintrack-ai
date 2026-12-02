import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import { hashOpaqueToken, hashPassword } from '../common/utils/password';
import type { PrismaService } from '../database/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService (unit)', () => {
  let service: AuthService;
  let prismaMock: {
    user: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    refreshToken: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    passwordResetToken: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let auditMock: { record: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    process.env['JWT_SECRET'] = 'fintrack_unit_auth_secret_12345678';

    prismaMock = {
      user: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      refreshToken: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      passwordResetToken: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: typeof prismaMock) => Promise<unknown>)(prismaMock);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    auditMock = { record: vi.fn().mockResolvedValue(undefined) };

    service = new AuthService(
      prismaMock as unknown as PrismaService,
      auditMock as unknown as AuditService,
    );
  });

  it('register cria usuário com Argon2id, emite tokens e não expõe passwordHash', async () => {
    const now = new Date();
    prismaMock.user.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'user-1',
        ...data,
        createdAt: now,
        updatedAt: now,
      }),
    );
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const res = await service.register({
      email: 'Test@Example.com',
      password: 'Password123',
      fullName: 'Daniel',
      preferredCurrency: 'BRL',
      timezone: 'America/Sao_Paulo',
    });

    expect(res.user.email).toBe('test@example.com');
    expect((res.user as unknown as Record<string, unknown>)['passwordHash']).toBeUndefined();
    expect(res.tokens.tokenType).toBe('Bearer');
    expect(res.tokens.accessToken.split('.')).toHaveLength(3);
    expect(res.tokens.refreshToken.length).toBeGreaterThan(20);
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.registered', userId: 'user-1' }),
    );
  });

  it('login rejeita senha incorreta com 401 genérico', async () => {
    const hash = await hashPassword('SenhaCorreta1');
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'a@b.com',
      passwordHash: hash,
    });

    await expect(service.login({ email: 'a@b.com', password: 'Errada123' })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('refresh detecta reuso de token já revogado e revoga toda a família', async () => {
    const raw = 'reused-refresh-token';
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      userId: 'user-1',
      familyId: 'fam-1',
      tokenHash: hashOpaqueToken(raw),
      revokedAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'a@b.com' },
    });

    await expect(service.refresh({ refreshToken: raw })).rejects.toThrow(UnauthorizedException);

    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-1', revokedAt: null },
      }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.refresh_token_reuse_detected' }),
    );
  });

  it('resetPassword rejeita token inválido ou expirado com 400', async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue(null);

    await expect(
      service.resetPassword({ token: 'invalid-token', newPassword: 'NewPassword1' }),
    ).rejects.toThrow(BadRequestException);
  });
});
