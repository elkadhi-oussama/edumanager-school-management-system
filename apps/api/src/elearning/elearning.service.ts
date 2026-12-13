import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PolicyService } from '../auth/policy/policy.service';
import { AssignmentSubmissionStatus, RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class ElearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly storageService: StorageService,
  ) {}

  async listCourses(user: AuthenticatedUser) {
    const where: Record<string, unknown> = {};

    if (user.roles.includes(RoleType.STUDENT)) {
      if (!user.studentId) return [];
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: user.studentId },
        select: { classId: true },
      });
      const classIds = enrollments.map((e) => e.classId);
      where.isPublished = true;
      where.OR = [
        { classId: { in: classIds } },
        { enrollments: { some: { studentId: user.studentId } } },
      ];
    } else if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: { in: childIds } },
        select: { classId: true },
      });
      where.isPublished = true;
      where.classId = { in: enrollments.map((e) => e.classId) };
    } else if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      where.teacherId = user.teacherId ?? '__none__';
    }

    return this.prisma.course.findMany({
      where,
      include: {
        subject: true,
        schoolClass: true,
        teacher: { select: { id: true, firstNameFr: true, lastNameFr: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: {
              orderBy: { orderIndex: 'asc' },
              include: { attachments: true },
            },
          },
        },
        quizzes: { include: { questions: { include: { options: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCourse(
    user: AuthenticatedUser,
    dto: {
      titleAr: string;
      titleFr: string;
      descriptionAr?: string;
      descriptionFr?: string;
      subjectId: string;
      academicYearId: string;
      classId?: string;
      isPublished?: boolean;
    },
  ) {
    if (dto.classId) {
      await this.policyService.assertTeacherAssignedToClass(user, dto.classId, dto.subjectId);
    }
    const teacherId =
      user.teacherId ??
      (await this.prisma.teacher.findFirst())?.id;
    if (!teacherId) throw new BadRequestException('Teacher profile required');

    return this.prisma.course.create({
      data: {
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        descriptionAr: dto.descriptionAr,
        descriptionFr: dto.descriptionFr,
        subjectId: dto.subjectId,
        academicYearId: dto.academicYearId,
        classId: dto.classId,
        teacherId,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  addSection(courseId: string, dto: { titleAr: string; titleFr: string; orderIndex?: number }) {
    return this.prisma.courseSection.create({
      data: { courseId, titleAr: dto.titleAr, titleFr: dto.titleFr, orderIndex: dto.orderIndex ?? 0 },
    });
  }

  addLesson(
    sectionId: string,
    dto: {
      titleAr: string;
      titleFr: string;
      contentAr?: string;
      contentFr?: string;
      videoUrl?: string;
      isPublished?: boolean;
    },
  ) {
    return this.prisma.lesson.create({
      data: {
        sectionId,
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        contentAr: dto.contentAr,
        contentFr: dto.contentFr,
        videoUrl: dto.videoUrl,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  async uploadLessonAttachment(
    lessonId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const stored = await this.storageService.uploadPrivate(`lessons/${lessonId}`, file);
    return this.prisma.lessonAttachment.create({
      data: {
        lessonId,
        fileName: stored.originalName,
        fileKey: stored.key,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
      },
    });
  }

  async getAttachmentDownloadUrl(attachmentId: string) {
    const att = await this.prisma.lessonAttachment.findUnique({ where: { id: attachmentId } });
    if (!att) throw new NotFoundException('Attachment not found');
    const url = await this.storageService.getSignedDownloadUrl(att.fileKey);
    return { url, fileName: att.fileName };
  }

  async listAssignments(user: AuthenticatedUser, classId?: string) {
    const where: Record<string, unknown> = {};
    if (user.roles.includes(RoleType.STUDENT) && user.studentId) {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: user.studentId },
        select: { classId: true },
      });
      where.classId = { in: enrollments.map((e) => e.classId) };
    } else if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: { in: childIds } },
        select: { classId: true },
      });
      where.classId = { in: enrollments.map((e) => e.classId) };
    } else if (user.roles.includes(RoleType.TEACHER) && !this.policyService.isAdmin(user)) {
      const assigned = await this.policyService.getTeacherAssignedClassIds(user);
      where.classId = classId && assigned.includes(classId) ? classId : { in: assigned };
    } else if (classId) {
      where.classId = classId;
    }

    return this.prisma.assignment.findMany({
      where,
      include: {
        schoolClass: true,
        subject: true,
        submissions: user.studentId
          ? { where: { studentId: user.studentId } }
          : { include: { student: { select: { id: true, firstNameFr: true, lastNameFr: true } } } },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async createAssignment(
    user: AuthenticatedUser,
    dto: {
      classId: string;
      subjectId: string;
      titleAr: string;
      titleFr: string;
      instructions: string;
      dueDate: string;
      maxScore?: number;
    },
  ) {
    await this.policyService.assertTeacherAssignedToClass(user, dto.classId, dto.subjectId);
    const teacherId = user.teacherId ?? (await this.prisma.teacher.findFirst())?.id;
    if (!teacherId) throw new BadRequestException('Teacher profile required');

    return this.prisma.assignment.create({
      data: {
        classId: dto.classId,
        subjectId: dto.subjectId,
        teacherId,
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        instructions: dto.instructions,
        dueDate: new Date(dto.dueDate),
        maxScore: dto.maxScore ?? 20,
      },
    });
  }

  async submitAssignment(user: AuthenticatedUser, assignmentId: string, content: string) {
    if (!user.studentId) throw new ForbiddenException('Only students can submit assignments');
    const assignment = await this.prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!assignment) throw new NotFoundException('Assignment not found');

    const isLate = new Date() > assignment.dueDate;
    return this.prisma.assignmentSubmission.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: user.studentId } },
      update: {
        content,
        status: isLate ? AssignmentSubmissionStatus.LATE : AssignmentSubmissionStatus.SUBMITTED,
        submittedAt: new Date(),
      },
      create: {
        assignmentId,
        studentId: user.studentId,
        content,
        status: isLate ? AssignmentSubmissionStatus.LATE : AssignmentSubmissionStatus.SUBMITTED,
      },
    });
  }

  async gradeSubmission(
    user: AuthenticatedUser,
    submissionId: string,
    dto: { score: number; feedback?: string },
  ) {
    const sub = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: { assignment: true },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    await this.policyService.assertTeacherAssignedToClass(user, sub.assignment.classId, sub.assignment.subjectId);

    return this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        score: dto.score,
        feedback: dto.feedback,
        status: AssignmentSubmissionStatus.GRADED,
        gradedAt: new Date(),
      },
    });
  }

  async createQuiz(dto: {
    courseId: string;
    titleAr: string;
    titleFr: string;
    durationMinutes?: number;
    passingScore?: number;
    questions: Array<{
      promptAr: string;
      promptFr: string;
      points?: number;
      options: Array<{ labelAr: string; labelFr: string; isCorrect: boolean }>;
    }>;
  }) {
    return this.prisma.quiz.create({
      data: {
        courseId: dto.courseId,
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        durationMinutes: dto.durationMinutes ?? 20,
        passingScore: dto.passingScore ?? 10,
        isPublished: true,
        questions: {
          create: dto.questions.map((q, idx) => ({
            promptAr: q.promptAr,
            promptFr: q.promptFr,
            points: q.points ?? 1,
            orderIndex: idx,
            options: { create: q.options },
          })),
        },
      },
      include: { questions: { include: { options: true } } },
    });
  }

  async submitQuizAttempt(
    user: AuthenticatedUser,
    quizId: string,
    answers: Array<{ questionId: string; selectedOptionId: string }>,
  ) {
    if (!user.studentId) throw new ForbiddenException('Only students can attempt quizzes');
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: { questions: { include: { options: true } } },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');

    let totalScore = 0;
    const answerRecords = answers.map((ans) => {
      const q = quiz.questions.find((item) => item.id === ans.questionId);
      const opt = q?.options.find((o) => o.id === ans.selectedOptionId);
      const isCorrect = Boolean(opt?.isCorrect);
      if (isCorrect && q) {
        totalScore += Number(q.points);
      }
      return {
        questionId: ans.questionId,
        selectedOptionId: ans.selectedOptionId,
        isCorrect,
      };
    });

    return this.prisma.quizAttempt.create({
      data: {
        quizId,
        studentId: user.studentId,
        score: totalScore,
        submittedAt: new Date(),
        answers: { create: answerRecords },
      },
      include: { answers: true },
    });
  }

  async markLessonComplete(user: AuthenticatedUser, courseId: string, lessonId: string) {
    if (!user.studentId) throw new ForbiddenException('Only students track lesson progress');
    return this.prisma.learningProgress.upsert({
      where: { studentId_lessonId: { studentId: user.studentId, lessonId } },
      update: { isCompleted: true, completedAt: new Date() },
      create: { studentId: user.studentId, courseId, lessonId, isCompleted: true, completedAt: new Date() },
    });
  }
}
