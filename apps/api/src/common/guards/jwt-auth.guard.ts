import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../decorators/current-user.decorator';

interface JwtPayload {
  sub?: unknown;
  email?: unknown;
  exp?: unknown;
}

interface RequestWithAuth {
  headers?: {
    authorization?: string;
  };
  user?: AuthenticatedUser;
}

function getJwtSecret(): string {
  const secret = process.env['JWT_SECRET'];
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET não configurado ou curto demais (mínimo 16 caracteres)');
  }
  return secret;
}

export function signJwtToken(
  payload: { sub: string; email?: string },
  expiresInSeconds = 3600,
  secret = getJwtSecret(),
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    }),
  ).toString('base64url');

  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

export function verifyJwtToken(token: string, secret = getJwtSecret()): AuthenticatedUser {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('Token JWT malformado');
  }

  const [headerB64, payloadB64, signatureB64] = parts as [string, string, string];

  const expectedSig = createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest();
  const actualSig = Buffer.from(signatureB64, 'base64url');

  if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
    throw new UnauthorizedException('Assinatura do token inválida');
  }

  let payload: JwtPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as JwtPayload;
  } catch {
    throw new UnauthorizedException('Payload do token inválido');
  }

  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new UnauthorizedException('Token sem identificador de usuário');
  }

  if (typeof payload.exp === 'number') {
    const now = Math.floor(Date.now() / 1000);
    if (now >= payload.exp) {
      throw new UnauthorizedException('Token expirado');
    }
  }

  return {
    id: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
  };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authHeader = request.headers?.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticação ausente');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Token de autenticação vazio');
    }

    request.user = verifyJwtToken(token);
    return true;
  }
}
