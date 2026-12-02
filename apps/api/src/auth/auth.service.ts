import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, type User } from '@fintrack/database';
import { AuditService } from '../audit/audit.service';
import { signJwtToken } from '../common/guards/jwt-auth.guard';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from '../common/utils/password';
import { PrismaService } from '../database/prisma.service';
import type {
  ForgotPasswordDto,
  LoginDto,
  LogoutDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.schemas';

export const ACCESS_TOKEN_TTL_SECONDS = 900; // 15 minutos
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutos

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  preferredCurrency: string;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: 'Bearer';
}

export interface AuthResponse {
  user: PublicUser;
  tokens: TokenPairResponse;
}

export interface ClientMetadata {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto, meta: ClientMetadata = {}): Promise<AuthResponse> {
    const email = dto.email.toLowerCase();
    const passwordHash = await hashPassword(dto.password);

    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName,
          preferredCurrency: dto.preferredCurrency,
          timezone: dto.timezone,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw error;
    }

    const tokens = await this.issueTokenPair(user, randomUUID(), meta);

    await this.audit.record({
      userId: user.id,
      action: 'auth.registered',
      entity: 'User',
      entityId: user.id,
    });

    return {
      user: this.toPublicUser(user),
      tokens,
    };
  }

  async login(dto: LoginDto, meta: ClientMetadata = {}): Promise<AuthResponse> {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const valid = await verifyPassword(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const tokens = await this.issueTokenPair(user, randomUUID(), meta);

    await this.audit.record({
      userId: user.id,
      action: 'auth.login',
      entity: 'User',
      entityId: user.id,
    });

    return {
      user: this.toPublicUser(user),
      tokens,
    };
  }

  async refresh(dto: RefreshTokenDto, meta: ClientMetadata = {}): Promise<TokenPairResponse> {
    const tokenHash = hashOpaqueToken(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const now = new Date();

    // Detecção de reuso: se o token já foi revogado/rotacionado, revoga toda a família de sessões
    if (existing.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.audit.record({
        userId: existing.userId,
        action: 'auth.refresh_token_reuse_detected',
        entity: 'RefreshToken',
        entityId: existing.id,
        metadata: { familyId: existing.familyId },
      });

      this.logger.warn(`Refresh token reuse detected for user ${existing.userId}`);
      throw new UnauthorizedException('Sessão revogada por reutilização de token');
    }

    if (existing.expiresAt <= now) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Refresh token expirado');
    }

    const rawNewRefresh = generateOpaqueToken(48);
    const newTokenHash = hashOpaqueToken(rawNewRefresh);
    const newExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: newTokenHash,
          familyId: existing.familyId,
          expiresAt: newExpiresAt,
          userAgent: meta.userAgent,
          ipAddress: meta.ipAddress,
        },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: now,
          replacedByTokenId: created.id,
        },
      });
    });

    await this.audit.record({
      userId: existing.userId,
      action: 'auth.token_refreshed',
      entity: 'RefreshToken',
      entityId: existing.id,
    });

    const accessToken = signJwtToken(
      { sub: existing.user.id, email: existing.user.email },
      ACCESS_TOKEN_TTL_SECONDS,
    );

    return {
      accessToken,
      refreshToken: rawNewRefresh,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      tokenType: 'Bearer',
    };
  }

  async logout(userId: string, dto: LogoutDto): Promise<void> {
    const now = new Date();

    if (dto.refreshToken) {
      const tokenHash = hashOpaqueToken(dto.refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, userId, revokedAt: null },
        data: { revokedAt: now },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await this.audit.record({
      userId,
      action: 'auth.logout',
      entity: 'User',
      entityId: userId,
      metadata: { scope: dto.refreshToken ? 'single_session' : 'all_sessions' },
    });
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const genericResponse = {
      message: 'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.',
    };

    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      return genericResponse;
    }

    const now = new Date();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    await this.audit.record({
      userId: user.id,
      action: 'auth.password_reset_requested',
      entity: 'User',
      entityId: user.id,
    });

    // Envio de e-mail será integrado no worker/notificações. Nunca logamos ou retornamos o token em claro.
    this.logger.log(`Password reset token generated for user ${user.id}`);

    return genericResponse;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = hashOpaqueToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    const now = new Date();
    if (!record || record.usedAt !== null || record.expiresAt <= now) {
      throw new BadRequestException('Token de recuperação inválido ou expirado');
    }

    const newPasswordHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: newPasswordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    await this.audit.record({
      userId: record.userId,
      action: 'auth.password_reset_completed',
      entity: 'User',
      entityId: record.userId,
    });
  }

  private async issueTokenPair(
    user: Pick<User, 'id' | 'email'>,
    familyId: string,
    meta: ClientMetadata,
  ): Promise<TokenPairResponse> {
    const rawRefreshToken = generateOpaqueToken(48);
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId,
        expiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });

    const accessToken = signJwtToken({ sub: user.id, email: user.email }, ACCESS_TOKEN_TTL_SECONDS);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      tokenType: 'Bearer',
    };
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      preferredCurrency: user.preferredCurrency,
      timezone: user.timezone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
