import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PolicyService } from '../auth/policy/policy.service';
import { AttendanceStatus, JustificationStatus, RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly auditService: AuditService,
  ) {}

  async list(
    user: AuthenticatedUser,
    filters: { classId?: string; studentId?: string; date?: string },
  ) {
    const where: Record<string, unknown> = {};
    if (filters.date) {
      where.date = new Date(filters.date);
    }

    if (user.roles.includes(RoleType.STUDENT)) {
      where.studentId = user.studentId ?? '__none__';
    } else if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      if (filters.studentId && !childIds.includes(filters.studentId)) {
        throw new ForbiddenException('Access denied to unrelated child attendance');
      }
      where.studentId = filters.studentId ?? { in: childIds };
    } else if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      const classIds = await this.policyService.getTeacherAssignedClassIds(user);
      if (filters.classId && !classIds.includes(filters.classId)) {
        throw new ForbiddenException('You are not assigned to this class');
      }
      where.classId = filters.classId ?? { in: classIds };
    } else {
      if (filters.classId) where.classId = filters.classId;
      if (filters.studentId) where.studentId = filters.studentId;
    }

    return this.prisma.attendance.findMany({
      where,
      include: {
        student: { select: { id: true, studentCode: true, firstNameAr: true, lastNameAr: true, firstNameFr: true, lastNameFr: true } },
        schoolClass: { select: { id: true, name: true } },
        justification: true,
      },
      orderBy: { date: 'desc' },
      take: 200,
    });
  }

  async recordBatch(
    user: AuthenticatedUser,
    dto: {
      classId: string;
      date: string;
      sessionCode?: string;
      records: Array<{ studentId: string; status: AttendanceStatus; remarks?: string }>;
    },
  ) {
    await this.policyService.assertTeacherAssignedToClass(user, dto.classId);

    const dateObj = new Date(dto.date);
    const sessionCode = dto.sessionCode ?? 'FULL_DAY';

    const results = await this.prisma.$transaction(async (tx) => {
      const saved = [];
      for (const rec of dto.records) {
        const upserted = await tx.attendance.upsert({
          where: {
            studentId_classId_date_sessionCode: {
              studentId: rec.studentId,
              classId: dto.classId,
              date: dateObj,
              sessionCode,
            },
          },
          update: {
            status: rec.status,
            remarks: rec.remarks,
            recordedBy: user.id,
          },
          create: {
            studentId: rec.studentId,
            classId: dto.classId,
            date: dateObj,
            sessionCode,
            status: rec.status,
            remarks: rec.remarks,
            recordedBy: user.id,
          },
        });
        saved.push(upserted);

        if (rec.status === AttendanceStatus.ABSENT || rec.status === AttendanceStatus.LATE) {
          const links = await tx.studentParent.findMany({
            where: { studentId: rec.studentId },
            include: { parent: true, student: true },
          });
          for (const link of links) {
            await tx.notification.create({
              data: {
                userId: link.parent.userId,
                category: 'ATTENDANCE',
                titleAr: rec.status === AttendanceStatus.ABSENT ? 'إشعار غياب' : 'إشعار تأخير',
                titleFr: rec.status === AttendanceStatus.ABSENT ? 'Avis d’absence' : 'Avis de retard',
                bodyAr: `تم تسجيل ${rec.status === AttendanceStatus.ABSENT ? 'غياب' : 'تأخير'} التلميذ ${link.student.firstNameAr} بتاريخ ${dto.date}`,
                bodyFr: `${link.student.firstNameFr} a été marqué(e) ${rec.status === AttendanceStatus.ABSENT ? 'absent(e)' : 'en retard'} le ${dto.date}.`,
                link: '/parent/attendance',
              },
            });
          }
        }
      }
      return saved;
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'ATTENDANCE_RECORDED',
      entity: 'Attendance',
      entityId: dto.classId,
      newValue: { date: dto.date, count: results.length },
    });

    return results;
  }

  async submitJustification(
    user: AuthenticatedUser,
    attendanceId: string,
    dto: { reason: string; documentKey?: string },
  ) {
    const attendance = await this.prisma.attendance.findUnique({ where: { id: attendanceId } });
    if (!attendance) throw new NotFoundException('Attendance record not found');

    await this.policyService.assertCanAccessStudent(user, attendance.studentId);

    return this.prisma.attendanceJustification.upsert({
      where: { attendanceId },
      update: { reason: dto.reason, documentKey: dto.documentKey, status: JustificationStatus.PENDING },
      create: {
        attendanceId,
        reason: dto.reason,
        documentKey: dto.documentKey,
        submittedBy: user.id,
      },
    });
  }

  async reviewJustification(
    user: AuthenticatedUser,
    justificationId: string,
    dto: { status: JustificationStatus; reviewNotes?: string },
  ) {
    const existing = await this.prisma.attendanceJustification.findUnique({
      where: { id: justificationId },
    });
    if (!existing) throw new NotFoundException('Justification not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.attendanceJustification.update({
        where: { id: justificationId },
        data: {
          status: dto.status,
          reviewNotes: dto.reviewNotes,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
      });
      if (dto.status === JustificationStatus.APPROVED) {
        await tx.attendance.update({
          where: { id: existing.attendanceId },
          data: { status: AttendanceStatus.EXCUSED },
        });
      }
      return updated;
    });
  }
}
