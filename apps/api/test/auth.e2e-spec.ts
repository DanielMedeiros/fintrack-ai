import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { hashOpaqueToken } from '../src/common/utils/password';
import { PrismaService } from '../src/database/prisma.service';

const TEST_JWT_SECRET = 'fintrack_e2e_auth_secret_at_least_32_chars';

describe('Identity & Auth (E2E)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const createdEmails: string[] = [];

  beforeAll(async () => {
    process.env['JWT_SECRET'] = TEST_JWT_SECRET;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma && createdEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdEmails } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('executa fluxo completo: register, duplicate 409, login, /users/me, acesso a /accounts, refresh rotation + reuse detection, logout e reset de senha', async () => {
    const email = `auth-e2e-${Date.now()}@fintrack.local`;
    createdEmails.push(email);

    // 1. Register
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email,
        password: 'Password123',
        fullName: 'Daniel Medeiros',
      },
    });
    expect(regRes.statusCode).toBe(201);
    const regBody = regRes.json() as {
      user: { id: string; email: string; fullName: string; passwordHash?: string };
      tokens: { accessToken: string; refreshToken: string; tokenType: string };
    };
    expect(regBody.user.email).toBe(email);
    expect(regBody.user.passwordHash).toBeUndefined();
    expect(regBody.tokens.tokenType).toBe('Bearer');

    // 2. Duplicate register -> 409
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email,
        password: 'Password123',
        fullName: 'Outro Nome',
      },
    });
    expect(dupRes.statusCode).toBe(409);

    // 3. Login com senha errada -> 401
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password: 'WrongPassword1' },
    });
    expect(badLogin.statusCode).toBe(401);

    // 4. Login válido -> 200
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password: 'Password123' },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginTokens = (
      loginRes.json() as { tokens: { accessToken: string; refreshToken: string } }
    ).tokens;

    // 5. GET & PATCH /api/v1/users/me
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me',
      headers: { authorization: `Bearer ${loginTokens.accessToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect((meRes.json() as { fullName: string }).fullName).toBe('Daniel Medeiros');

    const patchMe = await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me',
      headers: { authorization: `Bearer ${loginTokens.accessToken}` },
      payload: { fullName: 'Daniel M.', preferredCurrency: 'USD' },
    });
    expect(patchMe.statusCode).toBe(200);
    expect((patchMe.json() as { preferredCurrency: string }).preferredCurrency).toBe('USD');

    // 6. Access token funciona diretamente no Núcleo Financeiro (/api/v1/accounts)
    const accountsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/accounts',
      headers: { authorization: `Bearer ${loginTokens.accessToken}` },
    });
    expect(accountsRes.statusCode).toBe(200);

    // 7. Refresh token rotation
    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: loginTokens.refreshToken },
    });
    expect(refreshRes.statusCode).toBe(200);
    const rotated = refreshRes.json() as { accessToken: string; refreshToken: string };
    expect(rotated.refreshToken).not.toBe(loginTokens.refreshToken);

    // 8. Reuse detection: reutilizar o refresh token antigo retorna 401 e revoga o novo também!
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: loginTokens.refreshToken },
    });
    expect(reuseRes.statusCode).toBe(401);

    const revokedChildRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: rotated.refreshToken },
    });
    expect(revokedChildRes.statusCode).toBe(401);

    // 9. Logout revoga refresh token da sessão
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${regBody.tokens.accessToken}` },
      payload: { refreshToken: regBody.tokens.refreshToken },
    });
    expect(logoutRes.statusCode).toBe(204);

    const refreshAfterLogout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: regBody.tokens.refreshToken },
    });
    expect(refreshAfterLogout.statusCode).toBe(401);

    // 10. Reset de senha via token
    const rawResetToken = 'e2e-reset-token-1234567890';
    await prisma.passwordResetToken.create({
      data: {
        userId: regBody.user.id,
        tokenHash: hashOpaqueToken(rawResetToken),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: { token: rawResetToken, newPassword: 'NewPassword456' },
    });
    expect(resetRes.statusCode).toBe(204);

    // Login com nova senha funciona
    const loginNew = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password: 'NewPassword456' },
    });
    expect(loginNew.statusCode).toBe(200);
  });
});
