import { describe, expect, it } from 'vitest';
import { generateOpaqueToken, hashOpaqueToken, hashPassword, verifyPassword } from './password';

describe('password & token utilities (Argon2id)', () => {
  it('gera hash Argon2id válido e verifica senha correta/incorreta', async () => {
    const hash = await hashPassword('SenhaForte123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'SenhaForte123')).toBe(true);
    expect(await verifyPassword(hash, 'SenhaErrada123')).toBe(false);
  });

  it('retorna false com segurança para hash corrompido', async () => {
    expect(await verifyPassword('invalid-hash', 'qualquer')).toBe(false);
  });

  it('gera tokens opacos únicos e hash SHA-256 determinístico', () => {
    const t1 = generateOpaqueToken(32);
    const t2 = generateOpaqueToken(32);
    expect(t1).not.toBe(t2);
    expect(hashOpaqueToken(t1)).toBe(hashOpaqueToken(t1));
    expect(hashOpaqueToken(t1)).not.toBe(hashOpaqueToken(t2));
    expect(hashOpaqueToken(t1)).toHaveLength(64);
  });
});
