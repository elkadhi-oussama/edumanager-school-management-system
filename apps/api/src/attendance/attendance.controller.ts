import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsEnum, IsOptional, IsString, ValidateNested } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { AttendanceStatus, JustificationStatus } from '../generated/prisma/client';
import { AttendanceService } from './attendance.service';

class AttendanceRecordInput {
  @IsString() studentId!: string;
  @IsEnum(AttendanceStatus) status!: AttendanceStatus;
  @IsOptional() @IsString() remarks?: string;
}

class RecordAttendanceBatchDto {
  @IsString() classId!: string;
  @IsDateString() date!: string;
  @IsOptional() @IsString() sessionCode?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => AttendanceRecordInput)
  records!: AttendanceRecordInput[];
}

class SubmitJustificationDto {
  @IsString() reason!: string;
  @IsOptional() @IsString() documentKey?: string;
}

class ReviewJustificationDto {
  @IsEnum(JustificationStatus) status!: JustificationStatus;
  @IsOptional() @IsString() reviewNotes?: string;
}

@ApiTags('attendance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get()
  @RequirePermissions('attendance.read')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('classId') classId?: string,
    @Query('studentId') studentId?: string,
    @Query('date') date?: string,
  ) {
    return this.attendanceService.list(user, { classId, studentId, date });
  }

  @Post('batch')
  @RequirePermissions('attendance.record')
  recordBatch(@CurrentUser() user: AuthenticatedUser, @Body() dto: RecordAttendanceBatchDto) {
    return this.attendanceService.recordBatch(user, dto);
  }

  @Post(':id/justify')
  @RequirePermissions('attendance.justify')
  submitJustification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SubmitJustificationDto,
  ) {
    return this.attendanceService.submitJustification(user, id, dto);
  }

  @Patch('justifications/:id/review')
  @RequirePermissions('attendance.review')
  reviewJustification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewJustificationDto,
  ) {
    return this.attendanceService.reviewJustification(user, id, dto);
  }
}
