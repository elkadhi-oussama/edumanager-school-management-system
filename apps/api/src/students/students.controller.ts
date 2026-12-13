import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { StudentsQueryDto } from './students-query.dto';
import { Gender } from '../generated/prisma/client';
import { StudentsService } from './students.service';

class CreateStudentDto {
  @IsString() studentCode!: string;
  @IsString() firstNameAr!: string;
  @IsString() lastNameAr!: string;
  @IsString() firstNameFr!: string;
  @IsString() lastNameFr!: string;
  @IsDateString() birthDate!: string;
  @IsOptional() @IsString() birthPlace?: string;
  @IsEnum(Gender) gender!: Gender;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(8) password?: string;
  @IsOptional() @IsString() classId?: string;
  @IsOptional() @IsString() academicYearId?: string;
}

class UpdateStudentDto {
  @IsOptional() @IsString() firstNameAr?: string;
  @IsOptional() @IsString() lastNameAr?: string;
  @IsOptional() @IsString() firstNameFr?: string;
  @IsOptional() @IsString() lastNameFr?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() medicalNotes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

@ApiTags('students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @RequirePermissions('students.read')
 findAll(
  @CurrentUser() user: AuthenticatedUser,
  @Query() query: StudentsQueryDto,
) {
  return this.studentsService.findAll(user, query);
}

  @Get(':id')
  @RequirePermissions('students.read')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.studentsService.findOne(user, id);
  }

  @Post()
  @RequirePermissions('students.create')
  create(@Body() dto: CreateStudentDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentsService.create(dto, actor.id);
  }

  @Patch(':id')
  @RequirePermissions('students.update')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.update(id, dto, actor.id);
  }

  @Delete(':id')
  @RequirePermissions('students.update')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentsService.softDelete(id, actor.id);
  }
}
