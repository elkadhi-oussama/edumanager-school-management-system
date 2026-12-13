import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PolicyService } from '../auth/policy/policy.service';
import { GradeStatus, GradingMode, Prisma, RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly auditService: AuditService,
  ) {}

  convertScale(score: number, fromMax: number, toMax: number): number {
    if (fromMax <= 0 || toMax <= 0) {
      throw new BadRequestException('Scale maximum must be positive');
    }
    return Number(((score / fromMax) * toMax).toFixed(2));
  }

  listSchemes() {
    return this.prisma.gradingScheme.findMany({
      include: { educationCycle: true, gradeLevel: true, components: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createScheme(
    dto: {
      name: string;
      educationCycleId: string;
      gradeLevelId?: string;
      mode: GradingMode;
      maximumScore?: number;
      passingScore?: number;
      calculationMethod?: string;
      descriptiveScale?: string[];
      components?: Array<{ code: string; nameAr: string; nameFr: string; weight: number; coefficient: number }>;
    },
    actorId: string,
  ) {
    const scheme = await this.prisma.gradingScheme.create({
      data: {
        name: dto.name,
        educationCycleId: dto.educationCycleId,
        gradeLevelId: dto.gradeLevelId,
        mode: dto.mode,
        maximumScore: dto.maximumScore,
        passingScore: dto.passingScore,
        calculationMethod: dto.calculationMethod ?? 'WEIGHTED_AVERAGE',
        descriptiveScale: dto.descriptiveScale,
        components: dto.components
          ? { create: dto.components }
          : undefined,
      },
      include: { components: true },
    });

    await this.auditService.log({
      actorId,
      action: 'GRADING_SCHEME_CREATED',
      entity: 'GradingScheme',
      entityId: scheme.id,
      newValue: dto,
    });
    return scheme;
  }

  listExamTypes() {
    return this.prisma.examType.findMany();
  }

  async listExams(user: AuthenticatedUser, classId?: string) {
    const where: Record<string, unknown> = {};
    if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      const assigned = await this.policyService.getTeacherAssignedClassIds(user);
      where.classId = classId && assigned.includes(classId) ? classId : { in: assigned };
    } else if (classId) {
      where.classId = classId;
    }

    return this.prisma.exam.findMany({
      where,
      include: {
        schoolClass: true,
        subject: true,
        examType: true,
        gradingScheme: true,
        teacher: { select: { id: true, firstNameFr: true, lastNameFr: true } },
      },
      orderBy: { examDate: 'desc' },
    });
  }

  async createExam(
    user: AuthenticatedUser,
    dto: {
      title: string;
      term?: string;
      classId: string;
      subjectId: string;
      examTypeId: string;
      gradingSchemeId: string;
      examDate: string;
      maxScore?: number;
      coefficient?: number;
    },
  ) {
    await this.policyService.assertTeacherAssignedToClass(user, dto.classId, dto.subjectId);

    const teacherId = user.teacherId ?? (await this.prisma.teacherAssignment.findFirst({
      where: { classId: dto.classId, subjectId: dto.subjectId },
    }))?.teacherId;

    if (!teacherId) {
      throw new BadRequestException('No teacher assigned to this class and subject');
    }

    return this.prisma.exam.create({
      data: {
        title: dto.title,
        term: dto.term ?? 'TRIMESTER_1',
        classId: dto.classId,
        subjectId: dto.subjectId,
        teacherId,
        examTypeId: dto.examTypeId,
        gradingSchemeId: dto.gradingSchemeId,
        examDate: new Date(dto.examDate),
        maxScore: dto.maxScore,
        coefficient: dto.coefficient ?? 1,
      },
    });
  }

  async listGrades(
    user: AuthenticatedUser,
    filters: { studentId?: string; examId?: string; academicYearId?: string },
  ) {
    const where: Record<string, unknown> = {};
    if (filters.examId) where.examId = filters.examId;
    if (filters.academicYearId) {
      where.exam = { schoolClass: { academicYearId: filters.academicYearId } };
    }

    if (user.roles.includes(RoleType.STUDENT)) {
      where.studentId = user.studentId ?? '__none__';
      where.status = GradeStatus.PUBLISHED;
    } else if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      if (filters.studentId && !childIds.includes(filters.studentId)) {
        throw new ForbiddenException('Access denied to unrelated child grades');
      }
      where.studentId = filters.studentId ?? { in: childIds };
      where.status = GradeStatus.PUBLISHED;
    } else if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      const assignedClasses = await this.policyService.getTeacherAssignedClassIds(user);
      where.exam = { classId: { in: assignedClasses } };
      if (filters.studentId) where.studentId = filters.studentId;
    } else {
      if (filters.studentId) where.studentId = filters.studentId;
    }

    return this.prisma.grade.findMany({
      where,
      include: {
        student: { select: { id: true, studentCode: true, firstNameAr: true, lastNameAr: true, firstNameFr: true, lastNameFr: true } },
        exam: {
          include: {
            subject: true,
            examType: true,
            gradingScheme: true,
            schoolClass: { include: { academicYear: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upsertGrade(
    user: AuthenticatedUser,
    dto: {
      studentId: string;
      examId: string;
      numericScore?: number;
      descriptiveGrade?: string;
      comments?: string;
    },
  ) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: dto.examId },
      include: { gradingScheme: true },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    await this.policyService.assertTeacherAssignedToClass(user, exam.classId, exam.subjectId);

    const existing = await this.prisma.grade.findUnique({
      where: { studentId_examId: { studentId: dto.studentId, examId: dto.examId } },
    });

    if (existing && existing.status === GradeStatus.PUBLISHED && !user.permissions.includes('grades.publish') && !this.policyService.isAdmin(user)) {
      throw new ForbiddenException('Cannot modify a published grade without publishing authority');
    }

    let normalizedOutOf20: number | null = null;
    if (exam.gradingScheme.mode === GradingMode.NUMERIC) {
      if (dto.numericScore === undefined || dto.numericScore === null) {
        throw new BadRequestException('Numeric score is required for this grading scheme');
      }
      const maxScore = Number(exam.maxScore ?? exam.gradingScheme.maximumScore ?? 20);
      if (dto.numericScore < 0 || dto.numericScore > maxScore) {
        throw new BadRequestException(`Score must be between 0 and ${maxScore}`);
      }
      normalizedOutOf20 = this.convertScale(dto.numericScore, maxScore, 20);
    } else {
      if (!dto.descriptiveGrade) {
        throw new BadRequestException('Descriptive grade is required for kindergarten/preparatory scheme');
      }
    }

    const grade = await this.prisma.grade.upsert({
      where: { studentId_examId: { studentId: dto.studentId, examId: dto.examId } },
      update: {
        numericScore: dto.numericScore ?? null,
        descriptiveGrade: dto.descriptiveGrade ?? null,
        normalizedOutOf20,
        comments: dto.comments,
      },
      create: {
        studentId: dto.studentId,
        examId: dto.examId,
        numericScore: dto.numericScore ?? null,
        descriptiveGrade: dto.descriptiveGrade ?? null,
        normalizedOutOf20,
        coefficient: exam.coefficient,
        comments: dto.comments,
        status: GradeStatus.DRAFT,
        enteredById: user.id,
      },
    });

    if (existing && existing.status === GradeStatus.PUBLISHED) {
      await this.auditService.log({
        actorId: user.id,
        action: 'PUBLISHED_GRADE_MODIFIED',
        entity: 'Grade',
        entityId: grade.id,
        oldValue: existing,
        newValue: grade,
      });
    }

    return grade;
  }

  async publishExamGrades(user: AuthenticatedUser, examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: { subject: true },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    const grades = await this.prisma.grade.findMany({
      where: { examId, status: GradeStatus.DRAFT },
      include: { student: { include: { studentParents: { include: { parent: true } } } } },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.grade.updateMany({
        where: { examId, status: GradeStatus.DRAFT },
        data: { status: GradeStatus.PUBLISHED, publishedById: user.id, publishedAt: new Date() },
      });

      for (const g of grades) {
        for (const sp of g.student.studentParents) {
          await tx.notification.create({
            data: {
              userId: sp.parent.userId,
              category: 'GRADE',
              titleAr: 'نشر نتائج امتحان',
              titleFr: 'Publication de note',
              bodyAr: `تم نشر عدد مادة ${exam.subject.nameAr} للتلميذ ${g.student.firstNameAr}`,
              bodyFr: `La note de ${exam.subject.nameFr} pour ${g.student.firstNameFr} a été publiée.`,
              link: '/parent/grades',
            },
          });
        }
      }
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'GRADES_PUBLISHED',
      entity: 'Exam',
      entityId: examId,
      newValue: { publishedCount: grades.length },
    });

    return { publishedCount: grades.length };
  }

  async generateReportCard(
    user: AuthenticatedUser,
    studentId: string,
    academicYearId: string,
    term: string,
  ) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { studentId_academicYearId: { studentId, academicYearId } },
      include: {
        schoolClass: {
          include: {
            gradeLevel: {
              include: {
                cycle: { include: { gradingSchemes: true } },
              },
            },
          },
        },
      },
    });
    if (!enrollment) throw new NotFoundException('Student enrollment not found for academic year');

    const scheme = enrollment.schoolClass.gradeLevel.cycle.gradingSchemes[0];
    if (!scheme) throw new BadRequestException('No grading scheme configured for cycle');

    const grades = await this.prisma.grade.findMany({
      where: {
        studentId,
        status: GradeStatus.PUBLISHED,
        exam: {
          term,
          schoolClass: { academicYearId },
        },
      },
      include: { exam: { include: { subject: true } } },
    });

    const subjectBuckets = new Map<
      string,
      { subjectNameAr: string; subjectNameFr: string; totalWeighted: number; totalCoef: number; grades: unknown[] }
    >();

    for (const g of grades) {
      const subId = g.exam.subjectId;
      const bucket = subjectBuckets.get(subId) ?? {
        subjectNameAr: g.exam.subject.nameAr,
        subjectNameFr: g.exam.subject.nameFr,
        totalWeighted: 0,
        totalCoef: 0,
        grades: [],
      };
      const score = Number(g.normalizedOutOf20 ?? g.numericScore ?? 0);
      const coef = Number(g.coefficient);
      bucket.totalWeighted += score * coef;
      bucket.totalCoef += coef;
      bucket.grades.push({
        examTitle: g.exam.title,
        numericScore: g.numericScore,
        descriptiveGrade: g.descriptiveGrade,
        coefficient: coef,
      });
      subjectBuckets.set(subId, bucket);
    }

    let grandWeighted = 0;
    let grandCoef = 0;
    const breakdown = Array.from(subjectBuckets.entries()).map(([subjectId, b]) => {
      const avg = b.totalCoef > 0 ? Number((b.totalWeighted / b.totalCoef).toFixed(2)) : null;
      if (avg !== null) {
        grandWeighted += avg;
        grandCoef += 1;
      }
      return { subjectId, ...b, subjectAverage: avg };
    });

    const overallAverage =
      scheme.mode === GradingMode.NUMERIC && grandCoef > 0
        ? Number((grandWeighted / grandCoef).toFixed(2))
        : null;

    const breakdownJson = breakdown as unknown as Prisma.InputJsonValue;
    const reportCard = await this.prisma.reportCard.upsert({
      where: { studentId_academicYearId_term: { studentId, academicYearId, term } },
      update: {
        overallAverage,
        subjectBreakdown: breakdownJson,
        status: GradeStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      create: {
        studentId,
        academicYearId,
        gradingSchemeId: scheme.id,
        term,
        overallAverage,
        subjectBreakdown: breakdownJson,
        status: GradeStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'REPORT_CARD_GENERATED',
      entity: 'ReportCard',
      entityId: reportCard.id,
      newValue: { studentId, academicYearId, term, overallAverage },
    });

    return reportCard;
  }

  async getStudentReportCards(user: AuthenticatedUser, studentId: string) {
    await this.policyService.assertCanAccessStudent(user, studentId);
    const isRestricted = user.roles.includes(RoleType.STUDENT) || user.roles.includes(RoleType.PARENT);
    return this.prisma.reportCard.findMany({
      where: {
        studentId,
        ...(isRestricted ? { status: GradeStatus.PUBLISHED } : {}),
      },
      include: { academicYear: true, gradingScheme: true },
      orderBy: { academicYear: { startDate: 'desc' } },
    });
  }
}
