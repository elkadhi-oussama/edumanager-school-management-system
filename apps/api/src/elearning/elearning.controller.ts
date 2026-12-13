import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { ElearningService } from './elearning.service';

class CreateCourseDto {
  @IsString() titleAr!: string;
  @IsString() titleFr!: string;
  @IsOptional() @IsString() descriptionAr?: string;
  @IsOptional() @IsString() descriptionFr?: string;
  @IsString() subjectId!: string;
  @IsString() academicYearId!: string;
  @IsOptional() @IsString() classId?: string;
  @IsOptional() @IsBoolean() isPublished?: boolean;
}

class CreateAssignmentDto {
  @IsString() classId!: string;
  @IsString() subjectId!: string;
  @IsString() titleAr!: string;
  @IsString() titleFr!: string;
  @IsString() instructions!: string;
  @IsDateString() dueDate!: string;
  @IsOptional() @IsNumber() maxScore?: number;
}

@ApiTags('elearning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('elearning')
export class ElearningController {
  constructor(private readonly elearningService: ElearningService) {}

  @Get('courses')
  @RequirePermissions('elearning.read')
  listCourses(@CurrentUser() user: AuthenticatedUser) {
    return this.elearningService.listCourses(user);
  }

  @Post('courses')
  @RequirePermissions('elearning.manage')
  createCourse(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCourseDto) {
    return this.elearningService.createCourse(user, dto);
  }

  @Post('courses/:courseId/sections')
  @RequirePermissions('elearning.manage')
  addSection(
    @Param('courseId') courseId: string,
    @Body() dto: { titleAr: string; titleFr: string; orderIndex?: number },
  ) {
    return this.elearningService.addSection(courseId, dto);
  }

  @Post('sections/:sectionId/lessons')
  @RequirePermissions('elearning.manage')
  addLesson(
    @Param('sectionId') sectionId: string,
    @Body() dto: { titleAr: string; titleFr: string; contentAr?: string; contentFr?: string; videoUrl?: string },
  ) {
    return this.elearningService.addLesson(sectionId, dto);
  }

  @Post('lessons/:lessonId/attachments')
  @RequirePermissions('elearning.manage')
  @UseInterceptors(FileInterceptor('file'))
  uploadAttachment(
    @Param('lessonId') lessonId: string,
    @UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    return this.elearningService.uploadLessonAttachment(lessonId, file);
  }

  @Get('attachments/:id/download')
  @RequirePermissions('elearning.read')
  getDownloadUrl(@Param('id') id: string) {
    return this.elearningService.getAttachmentDownloadUrl(id);
  }

  @Post('courses/:courseId/lessons/:lessonId/complete')
  @RequirePermissions('elearning.submit')
  completeLesson(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') courseId: string,
    @Param('lessonId') lessonId: string,
  ) {
    return this.elearningService.markLessonComplete(user, courseId, lessonId);
  }

  @Get('assignments')
  @RequirePermissions('elearning.read')
  listAssignments(@CurrentUser() user: AuthenticatedUser, @Query('classId') classId?: string) {
    return this.elearningService.listAssignments(user, classId);
  }

  @Post('assignments')
  @RequirePermissions('elearning.manage')
  createAssignment(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAssignmentDto) {
    return this.elearningService.createAssignment(user, dto);
  }

  @Post('assignments/:id/submit')
  @RequirePermissions('elearning.submit')
  submitAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body('content') content: string,
  ) {
    return this.elearningService.submitAssignment(user, id, content);
  }

  @Post('submissions/:id/grade')
  @RequirePermissions('elearning.manage')
  gradeSubmission(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: { score: number; feedback?: string },
  ) {
    return this.elearningService.gradeSubmission(user, id, dto);
  }

  @Post('quizzes')
  @RequirePermissions('elearning.manage')
  createQuiz(
    @Body()
    dto: {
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
    },
  ) {
    return this.elearningService.createQuiz(dto);
  }

  @Post('quizzes/:id/attempt')
  @RequirePermissions('elearning.submit')
  submitQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') quizId: string,
    @Body('answers') answers: Array<{ questionId: string; selectedOptionId: string }>,
  ) {
    return this.elearningService.submitQuizAttempt(user, quizId, answers);
  }
}
