import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PolicyService } from '../auth/policy/policy.service';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
  ) {}

  @Get('dashboard')
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    if (this.policyService.isAdmin(user)) {
      const [
        totalStudents,
        totalTeachers,
        totalStaff,
        activeClasses,
        unpaidInvoices,
        financeAgg,
        recentAudit,
        todayAttendance,
      ] = await Promise.all([
        this.prisma.student.count({ where: { deletedAt: null, isActive: true } }),
        this.prisma.teacher.count({ where: { deletedAt: null, isActive: true } }),
        this.prisma.staff.count({ where: { deletedAt: null, isActive: true } }),
        this.prisma.class.count({ where: { deletedAt: null } }),
        this.prisma.invoice.count({ where: { status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } } }),
        this.prisma.invoice.aggregate({ _sum: { totalAmount: true, paidAmount: true, balanceDue: true } }),
        this.prisma.auditLog.findMany({
          include: { actor: { select: { firstName: true, lastName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 8,
        }),
        this.prisma.attendance.groupBy({ by: ['status'], _count: { id: true } }),
      ]);

      return {
        role: 'ADMIN',
        kpis: {
          totalStudents,
          totalTeachers,
          totalStaff,
          activeClasses,
          unpaidInvoices,
          totalRevenueCollected: Number(financeAgg._sum.paidAmount ?? 0),
          totalOutstanding: Number(financeAgg._sum.balanceDue ?? 0),
        },
        attendanceBreakdown: todayAttendance,
        recentActivity: recentAudit,
      };
    }

    return {
      role: user.roles[0],
      staffDepartment: user.staffDepartment,
      unreadNotifications: await this.prisma.notification.count({
        where: { userId: user.id, readAt: null },
      }),
    };
  }

  @Get('finance-overview')
  @RequirePermissions('reports.read')
  async financeOverview() {
    const [invoices, payments] = await Promise.all([
      this.prisma.invoice.groupBy({ by: ['status'], _count: { id: true }, _sum: { totalAmount: true, balanceDue: true } }),
      this.prisma.payment.groupBy({ by: ['method'], _count: { id: true }, _sum: { amount: true } }),
    ]);
    return { invoices, payments };
  }
}
