import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { PolicyService } from '../auth/policy/policy.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { Gender, RoleType } from '../generated/prisma/client';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
    private readonly policyService: PolicyService,
  ) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto & { classId?: string; academicYearId?: string }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { deletedAt: null };

    // Data Scope enforcement!
    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      where.id = { in: childIds };
    } else if (user.roles.includes(RoleType.STUDENT)) {
      where.id = user.studentId ?? '__none__';
    } else if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      const classIds = await this.policyService.getTeacherAssignedClassIds(user);
      where.enrollments = { some: { classId: { in: classIds } } };
    }

    if (query.classId || query.academicYearId) {
      where.enrollments = {
        some: {
          ...(query.classId ? { classId: query.classId } : {}),
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        },
      };
    }

    if (query.search) {
      where.OR = [
        { studentCode: { contains: query.search, mode: 'insensitive' } },
        { firstNameFr: { contains: query.search, mode: 'insensitive' } },
        { lastNameFr: { contains: query.search, mode: 'insensitive' } },
        { firstNameAr: { contains: query.search, mode: 'insensitive' } },
        { lastNameAr: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        include: {
          enrollments: {
            include: {
              academicYear: true,
              schoolClass: { include: { gradeLevel: { include: { cycle: true } } } },
            },
            orderBy: { enrolledAt: 'desc' },
          },
          studentParents: {
            include: { parent: { select: { id: true, firstNameFr: true, lastNameFr: true, firstNameAr: true, lastNameAr: true, phone: true } } },
          },
        },
        orderBy: { createdAt: query.sortOrder ?? 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.student.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(user: AuthenticatedUser, id: string) {
    await this.policyService.assertCanAccessStudent(user, id);
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, status: true, preferredLanguage: true } },
        enrollments: {
          include: {
            academicYear: true,
            schoolClass: { include: { gradeLevel: { include: { cycle: true } } } },
          },
          orderBy: { academicYear: { startDate: 'desc' } },
        },
        studentParents: {
          include: { parent: true },
        },
      },
    });
    if (!student || student.deletedAt) throw new NotFoundException('Student not found');
    return student;
  }

  async create(
    dto: {
      studentCode: string;
      firstNameAr: string;
      lastNameAr: string;
      firstNameFr: string;
      lastNameFr: string;
      birthDate: string;
      birthPlace?: string;
      gender: Gender;
      address?: string;
      email?: string;
      password?: string;
      classId?: string;
      academicYearId?: string;
    },
    actorId: string,
  ) {
    const codeExists = await this.prisma.student.findUnique({ where: { studentCode: dto.studentCode } });
    if (codeExists) throw new ConflictException('Student code already exists');

    let userId: string | undefined;
    if (dto.email && dto.password) {
      const email = dto.email.trim().toLowerCase();
      const emailExists = await this.prisma.user.findUnique({ where: { email } });
      if (emailExists) throw new ConflictException('Email already in use');
      const role = await this.prisma.role.findUnique({ where: { name: RoleType.STUDENT } });
      const passwordHash = await this.authService.hashPassword(dto.password);
      const user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstNameFr,
          lastName: dto.lastNameFr,
          userRoles: role ? { create: { roleId: role.id } } : undefined,
        },
      });
      userId = user.id;
    }

    const student = await this.prisma.student.create({
      data: {
        userId,
        studentCode: dto.studentCode,
        firstNameAr: dto.firstNameAr,
        lastNameAr: dto.lastNameAr,
        firstNameFr: dto.firstNameFr,
        lastNameFr: dto.lastNameFr,
        birthDate: new Date(dto.birthDate),
        birthPlace: dto.birthPlace,
        gender: dto.gender,
        address: dto.address,
        ...(dto.classId && dto.academicYearId
          ? {
              enrollments: {
                create: { classId: dto.classId, academicYearId: dto.academicYearId },
              },
            }
          : {}),
      },
      include: { enrollments: true },
    });

    await this.auditService.log({
      actorId,
      action: 'STUDENT_CREATED',
      entity: 'Student',
      entityId: student.id,
      newValue: { studentCode: student.studentCode, name: `${student.firstNameFr} ${student.lastNameFr}` },
    });

    return student;
  }

  async update(
    id: string,
    dto: Partial<{
      firstNameAr: string;
      lastNameAr: string;
      firstNameFr: string;
      lastNameFr: string;
      address: string;
      medicalNotes: string;
      isActive: boolean;
    }>,
    actorId: string,
  ) {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw new NotFoundException('Student not found');

    const updated = await this.prisma.student.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log({
      actorId,
      action: 'STUDENT_UPDATED',
      entity: 'Student',
      entityId: id,
      oldValue: existing,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string) {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw new NotFoundException('Student not found');

    await this.prisma.student.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.auditService.log({
      actorId,
      action: 'STUDENT_DELETED',
      entity: 'Student',
      entityId: id,
      oldValue: { studentCode: existing.studentCode },
    });

    return { deleted: true };
  }
}
