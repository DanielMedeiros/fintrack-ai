import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { signJwtToken, verifyJwtToken } from './jwt-auth.guard';

const TEST_SECRET = 'fintrack_unit_test_secret_123456';

describe('JWT utilities', () => {
  it('assina e valida um token JWT HS256 válido', () => {
    const token = signJwtToken({ sub: 'user-123', email: 'a@b.com' }, 3600, TEST_SECRET);
    const user = verifyJwtToken(token, TEST_SECRET);
    expect(user).toEqual({ id: 'user-123', email: 'a@b.com' });
  });

  it('rejeita token com assinatura adulterada', () => {
    const token = signJwtToken({ sub: 'user-123' }, 3600, TEST_SECRET);
    const tampered = `${token.slice(0, -4)}XXXX`;
    expect(() => verifyJwtToken(tampered, TEST_SECRET)).toThrow(UnauthorizedException);
  });

  it('rejeita token expirado', () => {
    const token = signJwtToken({ sub: 'user-123' }, -10, TEST_SECRET);
    expect(() => verifyJwtToken(token, TEST_SECRET)).toThrow(UnauthorizedException);
  });

  it('rejeita token malformado', () => {
    expect(() => verifyJwtToken('not-a-jwt', TEST_SECRET)).toThrow(UnauthorizedException);
  });
});
