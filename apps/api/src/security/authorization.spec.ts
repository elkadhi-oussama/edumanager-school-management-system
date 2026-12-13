import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as crypto from 'crypto';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PolicyService } from '../auth/policy/policy.service';
import { FinanceService } from '../finance/finance.service';
import { GradingService } from '../grading/grading.service';
import { TimetableService } from '../timetable/timetable.service';
import { TransportService } from '../transport/transport.service';
import { STAFF_DEPARTMENT_PERMISSIONS, ROLE_PERMISSIONS_MAP } from './permissions.constants';

function makeUser(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'user@edumanager.tn',
    firstName: 'Test',
    lastName: 'User',
    preferredLanguage: 'FR',
    roles: ['STUDENT'],
    permissions: [],
    ...overrides,
  };
}

describe('EduManager Security, RBAC & Business Logic', () => {
  it('Parent cannot access unrelated children', async () => {
    const mockPrisma = {
      studentParent: {
        findMany: jest.fn().mockResolvedValue([{ studentId: 'child-1' }]),
      },
    } as never;

    const policy = new PolicyService(mockPrisma);
    const parentUser = makeUser({ id: 'u-parent', roles: ['PARENT'], parentId: 'parent-1' });

    await expect(policy.assertCanAccessStudent(parentUser, 'child-1')).resolves.toBeUndefined();
    await expect(policy.assertCanAccessStudent(parentUser, 'unrelated-child')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('Student cannot modify or create grades (PermissionsGuard denies)', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockImplementation((key: string) => {
        if (key === 'required_permissions') return ['grades.create'];
        return false;
      }),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    const studentUser = makeUser({
      roles: ['STUDENT'],
      permissions: ROLE_PERMISSIONS_MAP.STUDENT,
    });

    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ user: studentUser }) }),
    } as never;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('Teacher cannot modify grades in unassigned classes', async () => {
    const mockPrisma = {
      exam: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'exam-1',
          classId: 'class-B',
          subjectId: 'math',
          gradingScheme: { mode: 'NUMERIC', maximumScore: 20 },
        }),
      },
      teacherAssignment: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as never;

    const policy = new PolicyService(mockPrisma);
    const audit = { log: jest.fn() } as never;
    const grading = new GradingService(mockPrisma, policy, audit);
    const teacher = makeUser({
      id: 'u-teacher',
      roles: ['TEACHER'],
      teacherId: 'teacher-1',
      permissions: ROLE_PERMISSIONS_MAP.TEACHER,
    });

    await expect(
      grading.upsertGrade(teacher, { studentId: 'stu-1', examId: 'exam-1', numericScore: 15 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('Accountant cannot modify academic records and Driver cannot access finance', () => {
    const reflector = new Reflector();
    const guard = new PermissionsGuard(reflector);

    const makeCtx = (user: AuthenticatedUser, perms: string[]) => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: string) => {
        if (key === 'required_permissions') return perms;
        return false;
      });
      return {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      } as never;
    };

    const accountant = makeUser({
      roles: ['STAFF'],
      staffDepartment: 'ACCOUNTANT',
      permissions: STAFF_DEPARTMENT_PERMISSIONS.ACCOUNTANT,
    });
    expect(() => guard.canActivate(makeCtx(accountant, ['academics.manage']))).toThrow(
      ForbiddenException,
    );

    const driver = makeUser({
      roles: ['STAFF'],
      staffDepartment: 'BUS_DRIVER',
      permissions: STAFF_DEPARTMENT_PERMISSIONS.BUS_DRIVER,
    });
    expect(() => guard.canActivate(makeCtx(driver, ['finance.read']))).toThrow(ForbiddenException);
  });

  it('Duplicate online payment webhooks are rejected safely without double-crediting', async () => {
    process.env.PAYMENT_WEBHOOK_SECRET = 'test_webhook_secret_key';
    const payload = {
      payment_ref: 'konnect_sess_123',
      transaction_id: 'konnect_tx_999',
      status: 'COMPLETED',
    };
    const rawBody = JSON.stringify(payload);
    const sig = crypto.createHmac('sha256', 'test_webhook_secret_key').update(rawBody).digest('hex');

    const mockPrisma = {
      paymentTransaction: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'tx-1',
          invoiceId: 'inv-1',
          paymentId: 'pmt-existing',
          status: 'SUCCEEDED',
          amount: 500,
        }),
      },
    } as never;

    const finance = new FinanceService(mockPrisma, new PolicyService(mockPrisma), { log: jest.fn() } as never);
    const result = await finance.handlePaymentWebhook('konnect', rawBody, { 'x-webhook-signature': sig }, payload);

    expect(result).toEqual({
      processed: false,
      duplicate: true,
      message: 'Duplicate webhook safely ignored',
    });
  });

  it('Partial payments calculate correct remaining balance and reject overpayment', async () => {
    const invoiceState = {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      totalAmount: 1200,
      paidAmount: 0,
      balanceDue: 1200,
      status: 'ISSUED',
      student: { studentCode: 'STU-1', firstNameFr: 'Samy', lastNameFr: 'Gharbi', firstNameAr: 'Ø³Ø§Ù…ÙŠ', lastNameAr: 'Ø§Ù„ØºØ±Ø¨ÙŠ' },
    };

    const mockTx = {
      invoice: {
        findUnique: jest.fn().mockImplementation(async () => ({ ...invoiceState })),
        update: jest.fn().mockImplementation(async ({ data }) => {
          invoiceState.paidAmount = data.paidAmount;
          invoiceState.balanceDue = data.balanceDue;
          invoiceState.status = data.status;
          return invoiceState;
        }),
      },
      payment: {
        create: jest.fn().mockResolvedValue({ id: 'pmt-1', amount: 500 }),
      },
      paymentReceipt: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'rec-1', receiptNumber: 'REC-2026-0001' }),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn().mockImplementation(async (cb) => cb(mockTx)),
    } as never;

    const finance = new FinanceService(mockPrisma, new PolicyService(mockPrisma), { log: jest.fn() } as never);

    const first = await finance.recordManualPayment(
      { invoiceId: 'inv-1', amount: 500, method: 'CASH' },
      'admin-1',
    );
    expect(first.balanceDue).toBe(700);
    expect(first.invoiceStatus).toBe('PARTIALLY_PAID');

    await expect(
      finance.recordManualPayment({ invoiceId: 'inv-1', amount: 800, method: 'CASH' }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('Historical academic records remain accessible across academic years', async () => {
    const mockPrisma = {
      studentParent: { findMany: jest.fn().mockResolvedValue([{ studentId: 'stu-1' }]) },
      reportCard: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'rc-2025', academicYear: { name: '2025-2026', status: 'ARCHIVED' }, overallAverage: 15.75 },
          { id: 'rc-2026', academicYear: { name: '2026-2027', status: 'ACTIVE' }, overallAverage: 16.5 },
        ]),
      },
    } as never;

    const grading = new GradingService(mockPrisma, new PolicyService(mockPrisma), { log: jest.fn() } as never);
    const parent = makeUser({ roles: ['PARENT'], parentId: 'parent-1' });
    const cards = await grading.getStudentReportCards(parent, 'stu-1');

    expect(cards).toHaveLength(2);
    expect(cards[0].academicYear.status).toBe('ARCHIVED');
  });

  it('Timetable rejects conflicting teacher, class, or classroom slots', async () => {
    const mockPrisma = {
      timetableEntry: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'c1', teacherId: 't1', classroomId: 'r1' }]),
      },
    } as never;

    const timetable = new TimetableService(mockPrisma);
    await expect(
      timetable.createEntry({
        academicYearId: 'y1',
        classId: 'c1',
        subjectId: 's1',
        teacherId: 't2',
        classroomId: 'r2',
        slotId: 'slot-1',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('GPS tracking refuses updates outside active IN_PROGRESS trips and never fabricates positions', async () => {
    process.env.GPS_PROVIDER = 'unconfigured';
    const mockPrisma = {
      transportTrip: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'trip-1',
          routeId: 'route-1',
          vehicleId: 'bus-1',
          status: 'NOT_STARTED',
          vehicle: { plateNumber: '215 TUN 4820' },
        }),
      },
      vehicleLocation: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as never;

    const transport = new TransportService(mockPrisma, new PolicyService(mockPrisma), { log: jest.fn() } as never);

    await expect(
      transport.recordGpsPosition({ tripId: 'trip-1', latitude: 36.8, longitude: 10.1, source: 'DEVICE' }),
    ).rejects.toThrow(BadRequestException);

    const admin = makeUser({ roles: ['ADMIN'] });
    const status = await transport.getTripLiveTracking(admin, 'trip-1');
    expect(status.liveTrackingAvailable).toBe(false);
    expect(status.lastKnownLocation).toBeNull();
  });
});

