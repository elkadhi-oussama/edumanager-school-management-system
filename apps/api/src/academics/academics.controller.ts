import { Body, ConflictException, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { AcademicYearStatus, EnrollmentStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateAcademicYearDto {
  @IsString() name!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsOptional() @IsEnum(AcademicYearStatus) status?: AcademicYearStatus;
  @IsOptional() @IsBoolean() isCurrent?: boolean;
}

class CreateCycleDto {
  @IsString() code!: string;
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsInt() orderIndex!: number;
}

class CreateGradeLevelDto {
  @IsString() cycleId!: string;
  @IsString() code!: string;
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsInt() orderIndex!: number;
}

class CreateClassDto {
  @IsString() academicYearId!: string;
  @IsString() gradeLevelId!: string;
  @IsOptional() @IsString() classroomId?: string;
  @IsString() name!: string;
  @IsOptional() @IsInt() capacity?: number;
}

class CreateClassroomDto {
  @IsString() code!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() building?: string;
  @IsOptional() @IsInt() capacity?: number;
  @IsOptional() @IsString() roomType?: string;
}

class CreateSubjectDto {
  @IsString() code!: string;
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsOptional() @IsNumber() defaultCoefficient?: number;
}

class EnrollStudentDto {
  @IsString() studentId!: string;
  @IsString() classId!: string;
  @IsString() academicYearId!: string;
}

@ApiTags('academics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('academics')
export class AcademicsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get('years')
  @RequirePermissions('academics.read')
  listYears() {
    return this.prisma.academicYear.findMany({ orderBy: { startDate: 'desc' } });
  }

  @Post('years')
  @RequirePermissions('academics.manage')
  async createYear(@Body() dto: CreateAcademicYearDto, @CurrentUser() actor: AuthenticatedUser) {
    if (dto.isCurrent) {
      await this.prisma.academicYear.updateMany({ data: { isCurrent: false } });
    }
    const year = await this.prisma.academicYear.create({
      data: {
        name: dto.name,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: dto.status ?? AcademicYearStatus.UPCOMING,
        isCurrent: dto.isCurrent ?? false,
      },
    });
    await this.auditService.log({ actorId: actor.id, action: 'ACADEMIC_YEAR_CREATED', entity: 'AcademicYear', entityId: year.id, newValue: year });
    return year;
  }

  @Patch('years/:id/activate')
  @RequirePermissions('academics.manage')
  async activateYear(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    await this.prisma.$transaction([
      this.prisma.academicYear.updateMany({ data: { isCurrent: false } }),
      this.prisma.academicYear.update({ where: { id }, data: { isCurrent: true, status: AcademicYearStatus.ACTIVE } }),
    ]);
    await this.auditService.log({ actorId: actor.id, action: 'ACADEMIC_YEAR_ACTIVATED', entity: 'AcademicYear', entityId: id });
    return { activated: true };
  }

  @Patch('years/:id/archive')
  @RequirePermissions('academics.manage')
  async archiveYear(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    const year = await this.prisma.academicYear.update({
      where: { id },
      data: { status: AcademicYearStatus.ARCHIVED, isCurrent: false },
    });
    await this.auditService.log({ actorId: actor.id, action: 'ACADEMIC_YEAR_ARCHIVED', entity: 'AcademicYear', entityId: id });
    return year;
  }

  @Get('cycles')
  @RequirePermissions('academics.read')
  listCycles() {
    return this.prisma.educationCycle.findMany({
      include: { gradeLevels: { orderBy: { orderIndex: 'asc' } }, gradingSchemes: true },
      orderBy: { orderIndex: 'asc' },
    });
  }

  @Post('cycles')
  @RequirePermissions('academics.manage')
  createCycle(@Body() dto: CreateCycleDto) {
    return this.prisma.educationCycle.create({ data: dto });
  }

  @Get('levels')
  @RequirePermissions('academics.read')
  listLevels() {
    return this.prisma.gradeLevel.findMany({ include: { cycle: true }, orderBy: { orderIndex: 'asc' } });
  }

  @Post('levels')
  @RequirePermissions('academics.manage')
  createLevel(@Body() dto: CreateGradeLevelDto) {
    return this.prisma.gradeLevel.create({ data: dto });
  }

  @Get('classrooms')
  @RequirePermissions('academics.read')
  listClassrooms() {
    return this.prisma.classroom.findMany({ orderBy: { code: 'asc' } });
  }

  @Post('classrooms')
  @RequirePermissions('academics.manage')
  createClassroom(@Body() dto: CreateClassroomDto) {
    return this.prisma.classroom.create({ data: dto });
  }

  @Get('classes')
  @RequirePermissions('academics.read')
  listClasses(@Query('academicYearId') academicYearId?: string) {
    return this.prisma.class.findMany({
      where: { deletedAt: null, ...(academicYearId ? { academicYearId } : {}) },
      include: {
        academicYear: true,
        gradeLevel: { include: { cycle: true } },
        defaultClassroom: true,
        _count: { select: { enrollments: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  @Post('classes')
  @RequirePermissions('academics.manage')
  createClass(@Body() dto: CreateClassDto) {
    return this.prisma.class.create({ data: dto });
  }

  @Get('subjects')
  @RequirePermissions('academics.read')
  listSubjects() {
    return this.prisma.subject.findMany({ where: { deletedAt: null }, orderBy: { nameFr: 'asc' } });
  }

  @Post('subjects')
  @RequirePermissions('academics.manage')
  createSubject(@Body() dto: CreateSubjectDto) {
    return this.prisma.subject.create({ data: dto });
  }

  @Post('enrollments')
  @RequirePermissions('academics.manage')
  async enrollStudent(@Body() dto: EnrollStudentDto, @CurrentUser() actor: AuthenticatedUser) {
    const existing = await this.prisma.enrollment.findUnique({
      where: { studentId_academicYearId: { studentId: dto.studentId, academicYearId: dto.academicYearId } },
    });
    if (existing) {
      throw new ConflictException('Student is already enrolled in this academic year');
    }

    const enrollment = await this.prisma.enrollment.create({
      data: {
        studentId: dto.studentId,
        classId: dto.classId,
        academicYearId: dto.academicYearId,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'STUDENT_ENROLLED',
      entity: 'Enrollment',
      entityId: enrollment.id,
      newValue: dto,
    });
    return enrollment;
  }
}
