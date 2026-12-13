import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsString } from 'class-validator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { DayOfWeek } from '../generated/prisma/client';
import { TimetableService } from './timetable.service';

class CreateSlotDto {
  @IsEnum(DayOfWeek) dayOfWeek!: DayOfWeek;
  @IsString() startTime!: string;
  @IsString() endTime!: string;
  @IsString() label!: string;
}

class CreateTimetableEntryDto {
  @IsString() academicYearId!: string;
  @IsString() classId!: string;
  @IsString() subjectId!: string;
  @IsString() teacherId!: string;
  @IsString() classroomId!: string;
  @IsString() slotId!: string;
}

@ApiTags('timetable')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('timetable')
export class TimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  @Get('slots')
  @RequirePermissions('timetable.read')
  listSlots() {
    return this.timetableService.listSlots();
  }

  @Post('slots')
  @RequirePermissions('timetable.manage')
  createSlot(@Body() dto: CreateSlotDto) {
    return this.timetableService.createSlot(dto);
  }

  @Get()
  @RequirePermissions('timetable.read')
  listEntries(
    @Query('academicYearId') academicYearId?: string,
    @Query('classId') classId?: string,
    @Query('teacherId') teacherId?: string,
  ) {
    return this.timetableService.listEntries({ academicYearId, classId, teacherId });
  }

  @Post()
  @RequirePermissions('timetable.manage')
  createEntry(@Body() dto: CreateTimetableEntryDto) {
    return this.timetableService.createEntry(dto);
  }
}
