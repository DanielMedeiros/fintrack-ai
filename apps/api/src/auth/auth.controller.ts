import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type ForgotPasswordDto,
  forgotPasswordSchema,
  type LoginDto,
  loginSchema,
  type LogoutDto,
  logoutSchema,
  type RefreshTokenDto,
  refreshTokenSchema,
  type RegisterDto,
  registerSchema,
  type ResetPasswordDto,
  resetPasswordSchema,
} from './auth.schemas';
import { type AuthResponse, AuthService, type TokenPairResponse } from './auth.service';

interface RequestMetaLike {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}

@ApiTags('auth')
@UseGuards(RateLimitGuard)
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ limit: 10, windowMs: 60_000, keyPrefix: 'auth:register' })
  @ApiOperation({ summary: 'Cadastra um novo usuário com hash Argon2id e emite tokens JWT' })
  register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto,
    @Req() req: RequestMetaLike,
  ): Promise<AuthResponse> {
    return this.authService.register(dto, this.extractMeta(req));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 10, windowMs: 60_000, keyPrefix: 'auth:login' })
  @ApiOperation({ summary: 'Autentica o usuário e retorna access token + refresh token' })
  login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Req() req: RequestMetaLike,
  ): Promise<AuthResponse> {
    return this.authService.login(dto, this.extractMeta(req));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 20, windowMs: 60_000, keyPrefix: 'auth:refresh' })
  @ApiOperation({ summary: 'Rotaciona o refresh token e emite novo access token' })
  refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) dto: RefreshTokenDto,
    @Req() req: RequestMetaLike,
  ): Promise<TokenPairResponse> {
    return this.authService.refresh(dto, this.extractMeta(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Revoga o refresh token atual (ou todas as sessões do usuário)' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(logoutSchema)) dto: LogoutDto = {},
  ): Promise<void> {
    await this.authService.logout(user.id, dto);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 5, windowMs: 60_000, keyPrefix: 'auth:forgot' })
  @ApiOperation({ summary: 'Solicita recuperação de senha (resposta genérica anti-enumeração)' })
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit({ limit: 5, windowMs: 60_000, keyPrefix: 'auth:reset' })
  @ApiOperation({ summary: 'Redefine a senha com token de uso único e revoga sessões ativas' })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
  ): Promise<void> {
    await this.authService.resetPassword(dto);
  }

  private extractMeta(req: RequestMetaLike): { userAgent?: string; ipAddress?: string } {
    const ua = req.headers?.['user-agent'];
    return {
      userAgent: typeof ua === 'string' ? ua.slice(0, 255) : undefined,
      ipAddress: req.ip,
    };
  }
}
