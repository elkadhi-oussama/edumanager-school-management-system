import {
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { RoleType, StaffDepartment } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STAFF_DEPARTMENT_PERMISSIONS } from '../security/permissions.constants';

class CreateStaffDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(10) password!: string;
  @IsString() employeeCode!: string;
  @IsString() firstNameAr!: string;
  @IsString() lastNameAr!: string;
  @IsString() firstNameFr!: string;
  @IsString() lastNameFr!: string;
  @IsEnum(StaffDepartment) department!: StaffDepartment;
  @IsString() jobTitle!: string;
  @IsOptional() @IsString() phone?: string;
}

@ApiTags('staff')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('staff')
export class StaffController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequirePermissions('staff.read')
  async findAll(@Query() query: PaginationQueryDto & { department?: StaffDepartment }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { deletedAt: null };
    if (query.department) where.department = query.department;
    if (query.search) {
      where.OR = [
        { employeeCode: { contains: query.search, mode: 'insensitive' } },
        { firstNameFr: { contains: query.search, mode: 'insensitive' } },
        { lastNameFr: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.staff.findMany({
        where,
        include: { user: { select: { id: true, email: true, status: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.staff.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  @Post()
  @RequirePermissions('staff.manage')
  async create(@Body() dto: CreateStaffDto, @CurrentUser() actor: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email already registered');
    }
    if (await this.prisma.staff.findUnique({ where: { employeeCode: dto.employeeCode } })) {
      throw new ConflictException('Employee code already exists');
    }

    const role = await this.prisma.role.findUnique({ where: { name: RoleType.STAFF } });
    const passwordHash = await this.authService.hashPassword(dto.password);
    const deptPermCodes = STAFF_DEPARTMENT_PERMISSIONS[dto.department] ?? [];
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: deptPermCodes } },
    });

    const staff = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstNameFr,
          lastName: dto.lastNameFr,
          phone: dto.phone,
          userRoles: role ? { create: { roleId: role.id } } : undefined,
        },
      });

      for (const p of perms) {
        await tx.userPermission.create({
          data: { userId: user.id, permissionId: p.id, granted: true },
        });
      }

      return tx.staff.create({
        data: {
          userId: user.id,
          employeeCode: dto.employeeCode,
          firstNameAr: dto.firstNameAr,
          lastNameAr: dto.lastNameAr,
          firstNameFr: dto.firstNameFr,
          lastNameFr: dto.lastNameFr,
          department: dto.department,
          jobTitle: dto.jobTitle,
          phone: dto.phone,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'STAFF_CREATED',
      entity: 'Staff',
      entityId: staff.id,
      newValue: { employeeCode: dto.employeeCode, department: dto.department },
    });
    return staff;
  }
}

