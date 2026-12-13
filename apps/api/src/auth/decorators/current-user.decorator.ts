import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleType, StaffDepartment } from '../../generated/prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  preferredLanguage: 'AR' | 'FR';
  roles: RoleType[];
  permissions: string[];
  staffDepartment?: StaffDepartment | null;
  teacherId?: string | null;
  studentId?: string | null;
  parentId?: string | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
