import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { LanguageCode } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class UpdateSchoolSettingsDto {
  @IsOptional() @IsString() schoolNameAr?: string;
  @IsOptional() @IsString() schoolNameFr?: string;
  @IsOptional() @IsString() addressAr?: string;
  @IsOptional() @IsString() addressFr?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() website?: string;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsEnum(LanguageCode) defaultLanguage?: LanguageCode;
  @IsOptional() @IsString() currency?: string;
}

@ApiTags('school-settings')
@Controller('school-settings')
export class SchoolSettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Public()
  @Get()
  async getSettings() {
    return (
      (await this.prisma.schoolSettings.findFirst()) ?? {
        schoolNameAr: 'إديومانيجر',
        schoolNameFr: 'EduManager',
        timezone: 'Africa/Tunis',
        defaultLanguage: 'FR',
        currency: 'TND',
      }
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Patch()
  @RequirePermissions('settings.manage')
  async updateSettings(
    @Body() dto: UpdateSchoolSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.schoolSettings.findFirst();
    const updated = existing
      ? await this.prisma.schoolSettings.update({ where: { id: existing.id }, data: dto })
      : await this.prisma.schoolSettings.create({
          data: {
            schoolNameAr: dto.schoolNameAr ?? 'مدرسة النخبة الخاصة',
            schoolNameFr: dto.schoolNameFr ?? 'École Privée EduManager',
            ...dto,
          },
        });

    await this.auditService.log({
      actorId: actor.id,
      action: 'SCHOOL_SETTINGS_UPDATED',
      entity: 'SchoolSettings',
      entityId: updated.id,
      oldValue: existing,
      newValue: updated,
    });

    return updated;
  }
}
