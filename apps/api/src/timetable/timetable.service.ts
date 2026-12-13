import { ConflictException, Injectable } from '@nestjs/common';
import { DayOfWeek } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TimetableService {
  constructor(private readonly prisma: PrismaService) {}

  listSlots() {
    return this.prisma.timetableSlot.findMany({
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  createSlot(dto: { dayOfWeek: DayOfWeek; startTime: string; endTime: string; label: string }) {
    return this.prisma.timetableSlot.create({ data: dto });
  }

  listEntries(filters: { academicYearId?: string; classId?: string; teacherId?: string }) {
    return this.prisma.timetableEntry.findMany({
      where: {
        ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.teacherId ? { teacherId: filters.teacherId } : {}),
      },
      include: {
        schoolClass: true,
        subject: true,
        teacher: { select: { id: true, firstNameAr: true, lastNameAr: true, firstNameFr: true, lastNameFr: true } },
        classroom: true,
        slot: true,
      },
      orderBy: { slot: { startTime: 'asc' } },
    });
  }

  async createEntry(dto: {
    academicYearId: string;
    classId: string;
    subjectId: string;
    teacherId: string;
    classroomId: string;
    slotId: string;
  }) {
    const conflicts = await this.prisma.timetableEntry.findMany({
      where: {
        academicYearId: dto.academicYearId,
        slotId: dto.slotId,
        OR: [
          { classId: dto.classId },
          { teacherId: dto.teacherId },
          { classroomId: dto.classroomId },
        ],
      },
    });

    if (conflicts.length > 0) {
      const reasons: string[] = [];
      if (conflicts.some((c) => c.classId === dto.classId)) reasons.push('CLASS_CONFLICT');
      if (conflicts.some((c) => c.teacherId === dto.teacherId)) reasons.push('TEACHER_CONFLICT');
      if (conflicts.some((c) => c.classroomId === dto.classroomId)) reasons.push('CLASSROOM_CONFLICT');
      throw new ConflictException(`Timetable conflict detected: ${reasons.join(', ')}`);
    }

    return this.prisma.timetableEntry.create({
      data: dto,
      include: { schoolClass: true, subject: true, teacher: true, classroom: true, slot: true },
    });
  }
}
