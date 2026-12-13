import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PolicyService } from '../auth/policy/policy.service';
import { RequestStatus, RoleType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateAnnouncementDto {
  @IsString() titleAr!: string;
  @IsString() titleFr!: string;
  @IsString() contentAr!: string;
  @IsString() contentFr!: string;
  @IsArray() @IsEnum(RoleType, { each: true }) targetRoles!: RoleType[];
}

class SendMessageDto {
  @IsString() receiverId!: string;
  @IsString() subject!: string;
  @IsString() body!: string;
}

class CreateParentRequestDto {
  @IsOptional() @IsString() studentId?: string;
  @IsString() category!: string;
  @IsString() subject!: string;
  @IsString() description!: string;
}

@ApiTags('communication')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('communication')
export class CommunicationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
  ) {}

  @Get('announcements')
  @RequirePermissions('communication.read')
  listAnnouncements(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.announcement.findMany({
      where: {
        isPublished: true,
        ...(this.policyService.isAdmin(user) ? {} : { targetRoles: { hasSome: user.roles } }),
      },
      include: { author: { select: { firstName: true, lastName: true } } },
      orderBy: { publishedAt: 'desc' },
      take: 30,
    });
  }

  @Post('announcements')
  @RequirePermissions('communication.send')
  createAnnouncement(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAnnouncementDto) {
    return this.prisma.announcement.create({
      data: { ...dto, authorId: user.id },
    });
  }

  @Get('notifications')
  @RequirePermissions('communication.read')
  listMyNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Patch('notifications/:id/read')
  @RequirePermissions('communication.read')
  markNotificationRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { readAt: new Date() },
    });
  }

  @Get('messages')
  @RequirePermissions('communication.read')
  listMyMessages(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.message.findMany({
      where: { OR: [{ senderId: user.id }, { receiverId: user.id }] },
      include: {
        sender: { select: { id: true, firstName: true, lastName: true, email: true } },
        receiver: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Post('messages')
  @RequirePermissions('communication.send')
  sendMessage(@CurrentUser() user: AuthenticatedUser, @Body() dto: SendMessageDto) {
    return this.prisma.message.create({
      data: { senderId: user.id, receiverId: dto.receiverId, subject: dto.subject, body: dto.body },
    });
  }

  @Get('requests')
  @RequirePermissions('communication.read')
  listRequests(@CurrentUser() user: AuthenticatedUser) {
    const where = user.roles.includes(RoleType.PARENT) ? { parentId: user.parentId ?? '__none__' } : {};
    return this.prisma.parentRequest.findMany({
      where,
      include: {
        parent: { select: { id: true, firstNameFr: true, lastNameFr: true, firstNameAr: true, lastNameAr: true } },
        student: { select: { id: true, firstNameFr: true, lastNameFr: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('requests')
  @RequirePermissions('requests.submit')
  async createRequest(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateParentRequestDto) {
    if (!user.parentId) throw new ForbiddenException('Only parents can submit parent requests');
    if (dto.studentId) {
      await this.policyService.assertCanAccessStudent(user, dto.studentId);
    }
    return this.prisma.parentRequest.create({
      data: {
        parentId: user.parentId,
        studentId: dto.studentId,
        category: dto.category,
        subject: dto.subject,
        description: dto.description,
      },
    });
  }

  @Patch('requests/:id/resolve')
  @RequirePermissions('requests.manage')
  resolveRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: { status: RequestStatus; resolution: string },
  ) {
    return this.prisma.parentRequest.update({
      where: { id },
      data: { status: dto.status, resolution: dto.resolution, handledById: user.id },
    });
  }
}
