import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PrismaService } from '../common/prisma.service';
import { IS_PUBLIC_KEY } from './permissions.decorator';
import { AuthUser } from './auth.types';

@Injectable()
export class JwtGuard implements CanActivate {
  private jwks?: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: AuthUser;
    }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }
    const token = header.slice(7);
    let payload: Awaited<ReturnType<JwtGuard['verify']>>;
    try {
      payload = await this.verify(token);
    } catch (error) {
      const expired = typeof error === 'object' && error !== null && 'code' in error && error.code === 'ERR_JWT_EXPIRED';
      throw new UnauthorizedException(expired ? 'Session expired' : 'Invalid token');
    }
    const sub = String(payload.sub ?? '');
    if (!sub) throw new UnauthorizedException('Token subject missing');

    const user = await this.prisma.user.findUnique({
      where: { keycloakSub: sub },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
      },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User is not provisioned');
    }

    const roles = user.roles.filter(item => item.role.organizationId === user.organizationId);
    const permissions = [
      ...new Set(roles.flatMap((item) => item.role.permissions.map((rp) => rp.permission.code))),
    ];
    request.user = {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      displayName: user.displayName,
      permissions,
      roles: roles.map((item) => item.role.name),
      clearanceRank: user.clearanceRank,
      primaryUnitId: user.primaryUnitId,
    };
    return true;
  }

  private async verify(token: string) {
    const mode = process.env.AUTH_MODE ?? 'keycloak';
    if (mode === 'test' && process.env.NODE_ENV !== 'production') {
      const secret = new TextEncoder().encode(process.env.JWT_TEST_SECRET ?? 'test-secret-not-for-production');
      const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
      return payload;
    }

    const issuer = `${process.env.KEYCLOAK_URL ?? 'http://localhost:8080'}/realms/${process.env.KEYCLOAK_REALM ?? 'aem'}`;
    if (!this.jwks) {
      this.jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
    }
    const { payload } = await jwtVerify(token, this.jwks, { issuer, audience: process.env.KEYCLOAK_AUDIENCE || undefined });
    return payload;
  }
}
