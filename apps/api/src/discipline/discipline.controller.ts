import {
  Body,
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
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PolicyService } from '../auth/policy/policy.service';
import { IncidentSeverity, IncidentStatus, RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateIncidentDto {
  @IsString() studentId!: string;
  @IsString() categoryId!: string;
  @IsDateString() incidentDate!: string;
  @IsOptional() @IsString() location?: string;
  @IsEnum(IncidentSeverity) severity!: IncidentSeverity;
  @IsString() description!: string;
  @IsOptional() @IsBoolean() notifyParent?: boolean;
}

class AddActionDto {
  @IsString() actionType!: string;
  @IsString() details!: string;
  @IsOptional() @IsEnum(IncidentStatus) nextStatus?: IncidentStatus;
}

class AddNoteDto {
  @IsString() note!: string;
  @IsOptional() @IsBoolean() isInternal?: boolean;
}

@ApiTags('discipline')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('discipline')
export class DisciplineController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly auditService: AuditService,
  ) {}

  @Get('categories')
  @RequirePermissions('discipline.read')
  listCategories() {
    return this.prisma.incidentCategory.findMany();
  }

  @Post('categories')
  @RequirePermissions('discipline.manage')
  createCategory(@Body() dto: { nameAr: string; nameFr: string; defaultSeverity: IncidentSeverity }) {
    return this.prisma.incidentCategory.create({ data: dto });
  }

  @Get('incidents')
  @RequirePermissions('discipline.read')
  async listIncidents(@CurrentUser() user: AuthenticatedUser, @Query('studentId') studentId?: string) {
    if (user.roles.includes(RoleType.STUDENT)) {
      throw new ForbiddenException('Discipline records are confidential');
    }

    if (studentId) {
      const { canViewInternalNotes } = await this.policyService.assertCanAccessDiscipline(user, studentId);
      return this.prisma.disciplineIncident.findMany({
        where: {
          studentId,
          ...(canViewInternalNotes ? {} : { parentNotified: true }),
        },
        include: {
          category: true,
          actions: true,
          parentResponses: true,
          ...(canViewInternalNotes ? { internalNotes: true } : {}),
        },
        orderBy: { incidentDate: 'desc' },
      });
    }

    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      return this.prisma.disciplineIncident.findMany({
        where: { studentId: { in: childIds }, parentNotified: true },
        include: {
          student: { select: { id: true, firstNameAr: true, firstNameFr: true, lastNameFr: true } },
          category: true,
          actions: true,
          parentResponses: true,
        },
        orderBy: { incidentDate: 'desc' },
      });
    }

    if (!this.policyService.isAdmin(user) && user.staffDepartment !== 'DISCIPLINE_OFFICER') {
      throw new ForbiddenException('Only authorized discipline staff may view school-wide incidents');
    }

    return this.prisma.disciplineIncident.findMany({
      include: {
        student: { select: { id: true, studentCode: true, firstNameAr: true, firstNameFr: true, lastNameFr: true } },
        category: true,
        actions: true,
        internalNotes: true,
        parentResponses: true,
      },
      orderBy: { incidentDate: 'desc' },
    });
  }

  @Post('incidents')
  @RequirePermissions('discipline.create')
  async createIncident(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateIncidentDto) {
    const incident = await this.prisma.disciplineIncident.create({
      data: {
        studentId: dto.studentId,
        categoryId: dto.categoryId,
        reportedById: user.id,
        incidentDate: new Date(dto.incidentDate),
        location: dto.location,
        severity: dto.severity,
        description: dto.description,
        parentNotified: dto.notifyParent ?? false,
      },
      include: { student: { include: { studentParents: { include: { parent: true } } } } },
    });

    if (dto.notifyParent) {
      for (const sp of incident.student.studentParents) {
        await this.prisma.notification.create({
          data: {
            userId: sp.parent.userId,
            category: 'DISCIPLINE',
            titleAr: 'إشعار سلوكي',
            titleFr: 'Notification disciplinaire',
            bodyAr: `تم تسجيل ملاحظة سلوكية تخص التلميذ ${incident.student.firstNameAr}`,
            bodyFr: `Un incident disciplinaire concernant ${incident.student.firstNameFr} a été enregistré.`,
            link: '/parent/discipline',
          },
        });
      }
    }

    await this.auditService.log({
      actorId: user.id,
      action: 'DISCIPLINE_INCIDENT_CREATED',
      entity: 'DisciplineIncident',
      entityId: incident.id,
      newValue: { studentId: dto.studentId, severity: dto.severity },
    });

    return incident;
  }

  @Post('incidents/:id/actions')
  @RequirePermissions('discipline.manage')
  async addAction(
    @Param('id') incidentId: string,
    @Body() dto: AddActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const action = await this.prisma.$transaction(async (tx) => {
      const created = await tx.disciplineAction.create({
        data: {
          incidentId,
          actionType: dto.actionType,
          details: dto.details,
          executedById: actor.id,
        },
      });
      if (dto.nextStatus) {
        await tx.disciplineIncident.update({ where: { id: incidentId }, data: { status: dto.nextStatus } });
      }
      return created;
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'DISCIPLINE_ACTION_ADDED',
      entity: 'DisciplineIncident',
      entityId: incidentId,
      newValue: dto,
    });
    return action;
  }

  @Post('incidents/:id/notes')
  @RequirePermissions('discipline.manage')
  addNote(
    @Param('id') incidentId: string,
    @Body() dto: AddNoteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.prisma.disciplineNote.create({
      data: {
        incidentId,
        authorId: actor.id,
        note: dto.note,
        isInternal: dto.isInternal ?? true,
      },
    });
  }

  @Post('incidents/:id/respond')
  @RequirePermissions('discipline.respond')
  async parentRespond(
    @Param('id') incidentId: string,
    @Body('message') message: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.parentId) throw new ForbiddenException('Only parents can submit parent responses');
    const incident = await this.prisma.disciplineIncident.findUnique({ where: { id: incidentId } });
    if (!incident || !incident.parentNotified) throw new NotFoundException('Incident not found');

    await this.policyService.assertCanAccessDiscipline(user, incident.studentId);
    return this.prisma.parentResponse.create({
      data: {
        incidentId,
        parentId: user.parentId,
        message,
      },
    });
  }
}
