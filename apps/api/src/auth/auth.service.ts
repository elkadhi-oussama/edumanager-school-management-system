import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserStatus } from '../generated/prisma/client';
import { LoginDto, ResetPasswordDto } from './dto/auth.dto';
import { decryptSecret, encryptSecret, generateBase32Secret, verifyTotp } from './totp.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  async login(dto: LoginDto, meta: { ip?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        userRoles: { include: { role: true } },
        staffProfile: { select: { department: true } },
      },
    });

    if (!user || user.deletedAt) {
      await this.auditService.log({
        action: 'AUTH_LOGIN_FAILED',
        entity: 'User',
        newValue: { email, reason: 'USER_NOT_FOUND' },
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to failed login attempts');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is inactive or suspended');
    }

    const validPassword = await argon2.verify(user.passwordHash, dto.password);
    if (!validPassword) {
      const attempts = user.failedLoginAttempts + 1;
      const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });
      await this.auditService.log({
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entity: 'User',
        entityId: user.id,
        newValue: { attempts },
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.mfaEnabled) {
      if (!dto.mfaCode) {
        return { mfaRequired: true };
      }
      if (!user.mfaSecretEncrypted) {
        throw new UnauthorizedException('MFA configuration missing');
      }
      const secret = decryptSecret(user.mfaSecretEncrypted);
      if (!verifyTotp(secret, dto.mfaCode)) {
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    const roles = user.userRoles.map((ur) => ur.role.name);
    const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN ?? '15m') as `${number}${'s' | 'm' | 'h' | 'd'}`;
    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, roles, type: 'access' },
      {
        secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
        expiresIn,
      },
    );

    const rawRefresh = crypto.randomBytes(48).toString('hex');
    const refreshTokenHash = this.hashToken(rawRefresh);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        expiresAt,
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: meta.ip ?? null,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entity: 'User',
      entityId: user.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      mfaRequired: false,
      accessToken,
      refreshToken: rawRefresh,
      csrfToken: crypto.randomBytes(24).toString('hex'),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        preferredLanguage: user.preferredLanguage,
        roles,
        staffDepartment: user.staffProfile?.department ?? null,
      },
    };
  }

  async refresh(rawRefreshToken: string, meta: { ip?: string; userAgent?: string }) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
          include: { userRoles: { include: { role: true } } },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    if (session.user.status !== UserStatus.ACTIVE || session.user.deletedAt) {
      throw new UnauthorizedException('User account inactive');
    }

    // Rotate refresh token
    const nextRawRefresh = crypto.randomBytes(48).toString('hex');
    const nextHash = this.hashToken(nextRawRefresh);

    await this.prisma.$transaction([
      this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.userSession.create({
        data: {
          userId: session.userId,
          refreshTokenHash: nextHash,
          ipAddress: meta.ip,
          userAgent: meta.userAgent,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    const roles = session.user.userRoles.map((ur) => ur.role.name);
    const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN ?? '15m') as `${number}${'s' | 'm' | 'h' | 'd'}`;
    const accessToken = await this.jwtService.signAsync(
      { sub: session.userId, roles, type: 'access' },
      {
        secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
        expiresIn,
      },
    );

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      csrfToken: crypto.randomBytes(24).toString('hex'),
    };
  }

  async logout(rawRefreshToken: string | undefined, userId?: string) {
    if (rawRefreshToken) {
      await this.prisma.userSession.updateMany({
        where: { refreshTokenHash: this.hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (userId) {
      await this.auditService.log({
        actorId: userId,
        action: 'AUTH_LOGOUT',
        entity: 'User',
        entityId: userId,
      });
    }
    return { loggedOut: true };
  }

  async requestPasswordReset(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Always return generic confirmation to prevent user enumeration
    if (!user || user.deletedAt) {
      return { message: 'If the account exists, a reset instruction has been generated.' };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(rawToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      entity: 'User',
      entityId: user.id,
    });

    return {
      message: 'If the account exists, a reset instruction has been generated.',
      ...(process.env.NODE_ENV === 'test' ? { testResetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await this.hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.log({
      actorId: record.userId,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: record.userId,
    });

    return { reset: true };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    const secret = generateBase32Secret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: encryptSecret(secret) },
    });

    const issuer = encodeURIComponent(process.env.MFA_ISSUER ?? 'EduManager-Tunisia');
    const account = encodeURIComponent(user.email);
    const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}`;
    return { secret, otpauthUrl };
  }

  async enableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecretEncrypted) {
      throw new BadRequestException('MFA setup not initiated');
    }
    const secret = decryptSecret(user.mfaSecretEncrypted);
    if (!verifyTotp(secret, code)) {
      throw new BadRequestException('Invalid verification code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    await this.auditService.log({
      actorId: userId,
      action: 'AUTH_MFA_ENABLED',
      entity: 'User',
      entityId: userId,
    });
    return { mfaEnabled: true };
  }
}
