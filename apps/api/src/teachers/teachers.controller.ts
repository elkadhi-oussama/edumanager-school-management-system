import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateTeacherDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(10) password!: string;
  @IsString() employeeCode!: string;
  @IsString() firstNameAr!: string;
  @IsString() lastNameAr!: string;
  @IsString() firstNameFr!: string;
  @IsString() lastNameFr!: string;
  @IsOptional() @IsString() specialization?: string;
  @IsOptional() @IsString() phone?: string;
}

class AssignTeacherDto {
  @IsString() classId!: string;
  @IsString() subjectId!: string;
  @IsString() academicYearId!: string;
  @IsOptional() @IsBoolean() isHomeroom?: boolean;
}

@ApiTags('teachers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('teachers')
export class TeachersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
  ) {}

  @Get('me/assignments')
  async myAssignments(@CurrentUser() user: AuthenticatedUser) {
    if (!user.teacherId) throw new ForbiddenException('Only teachers have teaching assignments');
    return this.prisma.teacherAssignment.findMany({
      where: { teacherId: user.teacherId },
      include: {
        schoolClass: { include: { gradeLevel: { include: { cycle: true } } } },
        subject: true,
        academicYear: true,
      },
    });
  }

  @Get()
  @RequirePermissions('teachers.read')
  async findAll(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { deletedAt: null };
    if (query.search) {
      where.OR = [
        { employeeCode: { contains: query.search, mode: 'insensitive' } },
        { firstNameFr: { contains: query.search, mode: 'insensitive' } },
        { lastNameFr: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.teacher.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, status: true } },
          teacherAssignments: {
            include: { schoolClass: true, subject: true, academicYear: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.teacher.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  @Post()
  @RequirePermissions('teachers.manage')
  async create(@Body() dto: CreateTeacherDto, @CurrentUser() actor: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email already registered');
    }
    if (await this.prisma.teacher.findUnique({ where: { employeeCode: dto.employeeCode } })) {
      throw new ConflictException('Employee code already exists');
    }

    const role = await this.prisma.role.findUnique({ where: { name: RoleType.TEACHER } });
    const passwordHash = await this.authService.hashPassword(dto.password);

    const teacher = await this.prisma.$transaction(async (tx) => {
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
      return tx.teacher.create({
        data: {
          userId: user.id,
          employeeCode: dto.employeeCode,
          firstNameAr: dto.firstNameAr,
          lastNameAr: dto.lastNameAr,
          firstNameFr: dto.firstNameFr,
          lastNameFr: dto.lastNameFr,
          specialization: dto.specialization,
          phone: dto.phone,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'TEACHER_CREATED',
      entity: 'Teacher',
      entityId: teacher.id,
      newValue: { employeeCode: dto.employeeCode, email },
    });
    return teacher;
  }

  @Post(':teacherId/assignments')
  @RequirePermissions('teachers.manage')
  async assign(
    @Param('teacherId') teacherId: string,
    @Body() dto: AssignTeacherDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const assignment = await this.prisma.teacherAssignment.upsert({
      where: {
        teacherId_classId_subjectId_academicYearId: {
          teacherId,
          classId: dto.classId,
          subjectId: dto.subjectId,
          academicYearId: dto.academicYearId,
        },
      },
      update: { isHomeroom: dto.isHomeroom ?? false },
      create: {
        teacherId,
        classId: dto.classId,
        subjectId: dto.subjectId,
        academicYearId: dto.academicYearId,
        isHomeroom: dto.isHomeroom ?? false,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'TEACHER_ASSIGNED',
      entity: 'TeacherAssignment',
      entityId: assignment.id,
      newValue: dto,
    });
    return assignment;
  }
}
