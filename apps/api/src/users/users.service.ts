import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateUserDto, UpdateUserStatusDto } from './dto/users.dto';
import { RoleType } from '../generated/prisma/client';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: PaginationQueryDto & { role?: RoleType }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { deletedAt: null };

    if (query.search) {
      where.OR = [
        { email: { contains: query.search, mode: 'insensitive' } },
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.role) {
      where.userRoles = { some: { role: { name: query.role } } };
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          preferredLanguage: true,
          status: true,
          mfaEnabled: true,
          lastLoginAt: true,
          createdAt: true,
          userRoles: { include: { role: true } },
          staffProfile: { select: { department: true, jobTitle: true } },
        },
        orderBy: { createdAt: query.sortOrder ?? 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async create(dto: CreateUserDto, actorId: string) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) {
      throw new ConflictException('Email is already registered');
    }

    const role = await this.prisma.role.findUnique({ where: { name: dto.role } });
    if (!role) {
      throw new NotFoundException(`Role ${dto.role} not found`);
    }

    const passwordHash = await this.authService.hashPassword(dto.password);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          preferredLanguage: dto.preferredLanguage ?? 'FR',
          userRoles: { create: { roleId: role.id } },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          status: true,
          preferredLanguage: true,
        },
      });

      if (dto.permissionCodes && dto.permissionCodes.length > 0) {
        const perms = await tx.permission.findMany({
          where: { code: { in: dto.permissionCodes } },
        });
        for (const p of perms) {
          await tx.userPermission.create({
            data: { userId: user.id, permissionId: p.id, granted: true },
          });
        }
      }

      return user;
    });

    await this.auditService.log({
      actorId,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: created.id,
      newValue: { email: created.email, role: dto.role },
    });

    return created;
  }

  async updateStatus(id: string, dto: UpdateUserStatusDto, actorId: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id },
      data: { status: dto.status },
      select: { id: true, email: true, status: true },
    });

    await this.auditService.log({
      actorId,
      action: 'USER_STATUS_UPDATED',
      entity: 'User',
      entityId: id,
      oldValue: { status: existing.status },
      newValue: { status: dto.status },
    });

    return updated;
  }

  async setUserPermissions(id: string, permissionCodes: string[], actorId: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    const perms = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    await this.prisma.$transaction([
      this.prisma.userPermission.deleteMany({ where: { userId: id } }),
      ...perms.map((p) =>
        this.prisma.userPermission.create({
          data: { userId: id, permissionId: p.id, granted: true },
        }),
      ),
    ]);

    await this.auditService.log({
      actorId,
      action: 'USER_PERMISSIONS_UPDATED',
      entity: 'User',
      entityId: id,
      newValue: { permissionCodes },
    });

    return { userId: id, permissionCodes };
  }
}
