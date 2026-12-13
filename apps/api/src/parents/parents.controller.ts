import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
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
import { PolicyService } from '../auth/policy/policy.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateParentDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
  @IsString() firstNameAr!: string;
  @IsString() lastNameAr!: string;
  @IsString() firstNameFr!: string;
  @IsString() lastNameFr!: string;
  @IsString() phone!: string;
  @IsOptional() @IsString() nationalId?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() profession?: string;
}

class LinkStudentDto {
  @IsString() studentId!: string;
  @IsString() relationship!: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

@ApiTags('parents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parents')
export class ParentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
    private readonly policyService: PolicyService,
  ) {}

  @Get('me/children')
  async myChildren(@CurrentUser() user: AuthenticatedUser) {
    if (!user.parentId) {
      throw new ForbiddenException('Only parent accounts have linked children');
    }
    return this.prisma.studentParent.findMany({
      where: { parentId: user.parentId },
      include: {
        student: {
          include: {
            enrollments: {
              include: {
                academicYear: true,
                schoolClass: { include: { gradeLevel: { include: { cycle: true } } } },
              },
              orderBy: { academicYear: { startDate: 'desc' } },
            },
          },
        },
      },
    });
  }

  @Get('me/children/:studentId/overview')
  async childOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('studentId') studentId: string,
  ) {
    await this.policyService.assertCanAccessStudent(user, studentId);
    const [student, grades, attendances, invoices, transport] = await Promise.all([
      this.prisma.student.findUnique({
        where: { id: studentId },
        include: { enrollments: { include: { schoolClass: true, academicYear: true } } },
      }),
      this.prisma.grade.findMany({
        where: { studentId, status: 'PUBLISHED' },
        include: { exam: { include: { subject: true, examType: true } } },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
      this.prisma.attendance.findMany({
        where: { studentId },
        include: { justification: true },
        orderBy: { date: 'desc' },
        take: 30,
      }),
      this.prisma.invoice.findMany({
        where: { studentId },
        include: { payments: { include: { receipt: true } }, items: { include: { feeType: true } } },
        orderBy: { issueDate: 'desc' },
      }),
      this.prisma.studentTransport.findFirst({
        where: { studentId, isActive: true },
        include: { route: { include: { vehicle: true, stops: true } }, stop: true },
      }),
    ]);

    return { student, grades, attendances, invoices, transport };
  }

  @Get()
  @RequirePermissions('parents.read')
  async findAll(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { deletedAt: null };
    if (query.search) {
      where.OR = [
        { firstNameFr: { contains: query.search, mode: 'insensitive' } },
        { lastNameFr: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.parent.findMany({
        where,
        include: {
          user: { select: { email: true, status: true } },
          studentParents: { include: { student: { select: { id: true, studentCode: true, firstNameFr: true, lastNameFr: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.parent.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  @Post()
  @RequirePermissions('parents.manage')
  async create(@Body() dto: CreateParentDto, @CurrentUser() actor: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Email already registered');

    const role = await this.prisma.role.findUnique({ where: { name: RoleType.PARENT } });
    const passwordHash = await this.authService.hashPassword(dto.password);

    const parent = await this.prisma.$transaction(async (tx) => {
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
      return tx.parent.create({
        data: {
          userId: user.id,
          nationalId: dto.nationalId,
          firstNameAr: dto.firstNameAr,
          lastNameAr: dto.lastNameAr,
          firstNameFr: dto.firstNameFr,
          lastNameFr: dto.lastNameFr,
          phone: dto.phone,
          address: dto.address,
          profession: dto.profession,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'PARENT_CREATED',
      entity: 'Parent',
      entityId: parent.id,
    });
    return parent;
  }

  @Post(':parentId/children')
  @RequirePermissions('parents.manage')
  async linkChild(
    @Param('parentId') parentId: string,
    @Body() dto: LinkStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const parent = await this.prisma.parent.findUnique({ where: { id: parentId } });
    if (!parent) throw new NotFoundException('Parent not found');
    const student = await this.prisma.student.findUnique({ where: { id: dto.studentId } });
    if (!student) throw new NotFoundException('Student not found');

    const link = await this.prisma.studentParent.upsert({
      where: { studentId_parentId: { studentId: dto.studentId, parentId } },
      update: { relationship: dto.relationship, isPrimary: dto.isPrimary ?? false },
      create: {
        studentId: dto.studentId,
        parentId,
        relationship: dto.relationship,
        isPrimary: dto.isPrimary ?? false,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'PARENT_CHILD_LINKED',
      entity: 'StudentParent',
      newValue: { parentId, studentId: dto.studentId, relationship: dto.relationship },
    });
    return link;
  }
}
