import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';

export interface AuthenticatedUser {
  id: string;
  email?: string;
}

interface RequestWithUser {
  user?: AuthenticatedUser;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user?.id) {
      throw new UnauthorizedException('Usuário não autenticado');
    }
    return request.user;
  },
);
