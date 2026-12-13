import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/refresh',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/payments/webhook',
  '/api/v1/transport/gps/webhook',
];

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;

    // Bearer-only API requests (without cookie auth) are immune to CSRF
    const hasCookieAuth = Boolean(req.cookies?.edumanager_access);
    if (!hasCookieAuth) return true;

    if (CSRF_EXEMPT_PATHS.some((p) => req.path.startsWith(p))) {
      return true;
    }

    const csrfCookie = req.cookies?.edumanager_csrf as string | undefined;
    const csrfHeader = req.headers['x-csrf-token'] as string | undefined;

    if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }

    return true;
  }
}
