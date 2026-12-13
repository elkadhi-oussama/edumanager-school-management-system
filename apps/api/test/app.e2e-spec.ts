import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';
import { ROLE_PERMISSIONS_MAP, STAFF_DEPARTMENT_PERMISSIONS } from '../../../prisma/seed/permissions';

describe('EduManager API Integration (Supertest)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const usersDb: Record<string, unknown> = {
    'admin-id': {
      id: 'admin-id',
      email: 'admin@edumanager.tn',
      firstName: 'Youssef',
      lastName: 'Admin',
      preferredLanguage: 'FR',
      status: 'ACTIVE',
      deletedAt: null,
      userRoles: [{ role: { name: 'ADMIN', rolePermissions: ROLE_PERMISSIONS_MAP.ADMIN.map((code) => ({ permission: { code } })) } }],
      userPermissions: [],
      staffProfile: null,
      teacherProfile: null,
      studentProfile: null,
      parentProfile: null,
    },
    'student-id': {
      id: 'student-id',
      email: 'student@edumanager.tn',
      firstName: 'Samy',
      lastName: 'Gharbi',
      preferredLanguage: 'FR',
      status: 'ACTIVE',
      deletedAt: null,
      userRoles: [{ role: { name: 'STUDENT', rolePermissions: ROLE_PERMISSIONS_MAP.STUDENT.map((code) => ({ permission: { code } })) } }],
      userPermissions: [],
      staffProfile: null,
      teacherProfile: null,
      studentProfile: { id: 'stu-profile-1' },
      parentProfile: null,
    },
    'driver-id': {
      id: 'driver-id',
      email: 'driver@edumanager.tn',
      firstName: 'Fathi',
      lastName: 'Mejri',
      preferredLanguage: 'FR',
      status: 'ACTIVE',
      deletedAt: null,
      userRoles: [{ role: { name: 'STAFF', rolePermissions: ROLE_PERMISSIONS_MAP.STAFF.map((code) => ({ permission: { code } })) } }],
      userPermissions: STAFF_DEPARTMENT_PERMISSIONS.BUS_DRIVER.map((code) => ({ granted: true, permission: { code } })),
      staffProfile: { id: 'staff-driver', department: 'BUS_DRIVER' },
      teacherProfile: null,
      studentProfile: null,
      parentProfile: null,
    },
  };

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    user: {
      findUnique: jest.fn().mockImplementation(({ where }: { where: { id?: string } }) =>
        Promise.resolve(where.id ? usersDb[where.id] ?? null : null),
      ),
    },
    schoolSettings: {
      findFirst: jest.fn().mockResolvedValue({
        schoolNameAr: 'مدرسة النخبة',
        schoolNameFr: 'École Privée El Nakhba',
        currency: 'TND',
        defaultLanguage: 'FR',
      }),
    },
    auditLog: { create: jest.fn() },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  function signToken(sub: string) {
    return jwtService.sign(
      { sub, type: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me' },
    );
  }

  it('GET /api/v1/health returns 200', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/v1/school-settings returns bilingual settings', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/school-settings');
    expect(res.status).toBe(200);
    expect(res.body.currency).toBe('TND');
  });

  it('Unauthenticated request to /api/v1/students returns 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/students');
    expect(res.status).toBe(401);
  });

  it('Student cannot POST /api/v1/grades (returns 403)', async () => {
    const token = signToken('student-id');
    const res = await request(app.getHttpServer())
      .post('/api/v1/grades')
      .set('Authorization', `Bearer ${token}`)
      .send({ studentId: 'stu-profile-1', examId: 'exam-1', numericScore: 20 });
    expect(res.status).toBe(403);
  });

  it('Bus driver cannot GET /api/v1/invoices (returns 403)', async () => {
    const token = signToken('driver-id');
    const res = await request(app.getHttpServer())
      .get('/api/v1/invoices')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('Admin can GET /api/v1/auth/me (returns 200 with full context)', async () => {
    const token = signToken('admin-id');
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toContain('ADMIN');
  });
});
