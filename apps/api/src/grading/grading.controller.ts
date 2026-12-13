import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { GradingMode } from '../generated/prisma/client';
import { GradingService } from './grading.service';

class CreateGradingSchemeDto {
  @IsString() name!: string;
  @IsString() educationCycleId!: string;
  @IsOptional() @IsString() gradeLevelId?: string;
  @IsEnum(GradingMode) mode!: GradingMode;
  @IsOptional() @IsNumber() maximumScore?: number;
  @IsOptional() @IsNumber() passingScore?: number;
  @IsOptional() @IsString() calculationMethod?: string;
  @IsOptional() @IsArray() descriptiveScale?: string[];
  @IsOptional() @IsArray() components?: Array<{ code: string; nameAr: string; nameFr: string; weight: number; coefficient: number }>;
}

class CreateExamDto {
  @IsString() title!: string;
  @IsOptional() @IsString() term?: string;
  @IsString() classId!: string;
  @IsString() subjectId!: string;
  @IsString() examTypeId!: string;
  @IsString() gradingSchemeId!: string;
  @IsDateString() examDate!: string;
  @IsOptional() @IsNumber() maxScore?: number;
  @IsOptional() @IsNumber() coefficient?: number;
}

class UpsertGradeDto {
  @IsString() studentId!: string;
  @IsString() examId!: string;
  @IsOptional() @IsNumber() numericScore?: number;
  @IsOptional() @IsString() descriptiveGrade?: string;
  @IsOptional() @IsString() comments?: string;
}

class GenerateReportCardDto {
  @IsString() academicYearId!: string;
  @IsString() term!: string;
}

@ApiTags('grading')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Get('grading-schemes')
  @RequirePermissions('grades.read')
  listSchemes() {
    return this.gradingService.listSchemes();
  }

  @Post('grading-schemes')
  @RequirePermissions('grading.configure')
  createScheme(@Body() dto: CreateGradingSchemeDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.gradingService.createScheme(dto, actor.id);
  }

  @Get('exams/types')
  @RequirePermissions('exams.read')
  listExamTypes() {
    return this.gradingService.listExamTypes();
  }

  @Get('exams')
  @RequirePermissions('exams.read')
  listExams(@CurrentUser() user: AuthenticatedUser, @Query('classId') classId?: string) {
    return this.gradingService.listExams(user, classId);
  }

  @Post('exams')
  @RequirePermissions('exams.manage')
  createExam(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateExamDto) {
    return this.gradingService.createExam(user, dto);
  }

  @Get('grades')
  @RequirePermissions('grades.read')
  listGrades(
    @CurrentUser() user: AuthenticatedUser,
    @Query('studentId') studentId?: string,
    @Query('examId') examId?: string,
    @Query('academicYearId') academicYearId?: string,
  ) {
    return this.gradingService.listGrades(user, { studentId, examId, academicYearId });
  }

  @Post('grades')
  @RequirePermissions('grades.create')
  upsertGrade(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertGradeDto) {
    return this.gradingService.upsertGrade(user, dto);
  }

  @Post('exams/:examId/publish-grades')
  @RequirePermissions('grades.publish')
  publishExamGrades(@CurrentUser() user: AuthenticatedUser, @Param('examId') examId: string) {
    return this.gradingService.publishExamGrades(user, examId);
  }

  @Post('students/:studentId/report-cards')
  @RequirePermissions('grades.publish')
  generateReportCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('studentId') studentId: string,
    @Body() dto: GenerateReportCardDto,
  ) {
    return this.gradingService.generateReportCard(user, studentId, dto.academicYearId, dto.term);
  }

  @Get('students/:studentId/report-cards')
  @RequirePermissions('grades.read')
  getStudentReportCards(
    @CurrentUser() user: AuthenticatedUser,
    @Param('studentId') studentId: string,
  ) {
    return this.gradingService.getStudentReportCards(user, studentId);
  }
}
