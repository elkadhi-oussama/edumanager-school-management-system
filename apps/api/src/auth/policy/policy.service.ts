import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleType, StaffDepartment } from '../../generated/prisma/client';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

@Injectable()
export class PolicyService {
  constructor(private readonly prisma: PrismaService) {}

  isAdmin(user: AuthenticatedUser): boolean {
    return user.roles.includes(RoleType.ADMIN);
  }

  async getLinkedStudentIdsForParent(user: AuthenticatedUser): Promise<string[]> {
    if (!user.parentId) return [];
    const links = await this.prisma.studentParent.findMany({
      where: { parentId: user.parentId },
      select: { studentId: true },
    });
    return links.map((l) => l.studentId);
  }

  async getTeacherAssignedClassIds(user: AuthenticatedUser): Promise<string[]> {
    if (!user.teacherId) return [];
    const assignments = await this.prisma.teacherAssignment.findMany({
      where: { teacherId: user.teacherId },
      select: { classId: true },
    });
    return Array.from(new Set(assignments.map((a) => a.classId)));
  }

  async assertCanAccessStudent(user: AuthenticatedUser, studentId: string): Promise<void> {
    if (this.isAdmin(user)) return;

    if (user.roles.includes(RoleType.STUDENT)) {
      if (user.studentId === studentId) return;
      throw new ForbiddenException('Students may only access their own records');
    }

    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.getLinkedStudentIdsForParent(user);
      if (childIds.includes(studentId)) return;
      throw new ForbiddenException('Parents may only access their linked children');
    }

    if (user.roles.includes(RoleType.TEACHER)) {
      const classIds = await this.getTeacherAssignedClassIds(user);
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { studentId, classId: { in: classIds } },
      });
      if (enrollment) return;
      throw new ForbiddenException('Teachers may only access students in assigned classes');
    }

    if (user.roles.includes(RoleType.STAFF)) {
      if (user.permissions.includes('students.read')) return;
      throw new ForbiddenException('Staff member is not authorized to view student records');
    }

    throw new ForbiddenException('Access denied');
  }

  async assertTeacherAssignedToClass(
    user: AuthenticatedUser,
    classId: string,
    subjectId?: string,
  ): Promise<void> {
    if (this.isAdmin(user)) return;
    if (!user.roles.includes(RoleType.TEACHER) || !user.teacherId) {
      throw new ForbiddenException('Only assigned teachers or administrators may perform this action');
    }

    const assignment = await this.prisma.teacherAssignment.findFirst({
      where: {
        teacherId: user.teacherId,
        classId,
        ...(subjectId ? { subjectId } : {}),
      },
    });

    if (!assignment) {
      throw new ForbiddenException('You are not assigned to this class/subject');
    }
  }

  async assertCanAccessDiscipline(user: AuthenticatedUser, studentId: string): Promise<{
    canViewInternalNotes: boolean;
  }> {
    if (this.isAdmin(user) || user.staffDepartment === StaffDepartment.DISCIPLINE_OFFICER) {
      return { canViewInternalNotes: true };
    }

    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.getLinkedStudentIdsForParent(user);
      if (!childIds.includes(studentId)) {
        throw new ForbiddenException('Access denied to unrelated student discipline records');
      }
      return { canViewInternalNotes: false };
    }

    throw new ForbiddenException('Discipline records are strictly confidential');
  }

  async assertCanAccessDietary(user: AuthenticatedUser, studentId: string): Promise<void> {
    if (this.isAdmin(user) || user.staffDepartment === StaffDepartment.CAFETERIA_MANAGER) {
      return;
    }
    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.getLinkedStudentIdsForParent(user);
      if (childIds.includes(studentId)) return;
    }
    throw new ForbiddenException('Dietary and allergy information is restricted');
  }
}
