import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import * as argon2 from 'argon2';
import {
  AcademicYearStatus,
  DayOfWeek,
  FeeCategory,
  Gender,
  GradeStatus,
  GradingMode,
  IncidentSeverity,
  InvoiceStatus,
  LanguageCode,
  MealType,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  RoleType,
  StaffDepartment,
  UserStatus,
} from '../../apps/api/src/generated/prisma/client.js';
import {
  PERMISSIONS_CATALOG,
  ROLE_PERMISSIONS_MAP,
  STAFF_DEPARTMENT_PERMISSIONS,
} from '../../apps/api/src/security/permissions.constants.js';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main() {
  console.log('Seeding EduManager database...');

  // 1. Permissions & Roles
  for (const perm of PERMISSIONS_CATALOG) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  for (const roleName of Object.values(RoleType)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: `${roleName} system role`,
      },
    });

    const targetPerms = ROLE_PERMISSIONS_MAP[roleName] ?? [];
    for (const code of targetPerms) {
      const permId = permByCode.get(code);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  const roleMap = new Map(
    (await prisma.role.findMany()).map((r) => [r.name, r.id]),
  );

  // 2. School Settings (Single Branch Tunisia)
  const existingSettings = await prisma.schoolSettings.findFirst();
  if (!existingSettings) {
    await prisma.schoolSettings.create({
      data: {
        schoolNameAr: 'Ù…Ø¯Ø±Ø³Ø© Ø§Ù„Ù†Ø®Ø¨Ø© Ø§Ù„Ø®Ø§ØµØ© Ø¨ØªÙˆÙ†Ø³',
        schoolNameFr: 'Ã‰cole PrivÃ©e El Nakhba Tunis',
        addressAr: 'Ø´Ø§Ø±Ø¹ Ø§Ù„Ø­Ø¨ÙŠØ¨ Ø¨ÙˆØ±Ù‚ÙŠØ¨Ø©ØŒ Ø§Ù„Ù…Ù†Ø²Ù‡ 6ØŒ Ø£Ø±ÙŠØ§Ù†Ø© 2091ØŒ ØªÙˆÙ†Ø³',
        addressFr: 'Avenue Habib Bourguiba, El Menzah 6, Ariana 2091, Tunisie',
        phone: '+216 71 234 567',
        email: 'contact@edumanager.tn',
        website: 'https://edumanager.tn',
        timezone: 'Africa/Tunis',
        defaultLanguage: LanguageCode.FR,
        currency: 'TND',
      },
    });
  }

  // 3. Users (Admin + Demo Accounts for Dev/Test)
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const demoPassword = process.env.SEED_DEV_DEMO_PASSWORD;

if (!adminPassword || !demoPassword) {
  throw new Error(
    'SEED_ADMIN_PASSWORD and SEED_DEV_DEMO_PASSWORD must be configured.',
  );
}
  const adminHash = await hashPassword(adminPassword);
  const demoHash = await hashPassword(demoPassword);

  const adminUser = await prisma.user.upsert({
    where: { email: process.env.SEED_ADMIN_EMAIL || 'admin@edumanager.tn' },
    update: {},
    create: {
      email: process.env.SEED_ADMIN_EMAIL || 'admin@edumanager.tn',
      passwordHash: adminHash,
      firstName: 'Youssef',
      lastName: 'Ben Salah',
      phone: '+216 98 100 001',
      preferredLanguage: LanguageCode.FR,
      status: UserStatus.ACTIVE,
      userRoles: { create: { roleId: roleMap.get(RoleType.ADMIN)! } },
    },
  });

  // Teacher User & Profile
  const teacherUser = await prisma.user.upsert({
    where: { email: 'teacher@edumanager.tn' },
    update: {},
    create: {
      email: 'teacher@edumanager.tn',
      passwordHash: demoHash,
      firstName: 'Amira',
      lastName: 'Trabelsi',
      phone: '+216 98 200 001',
      preferredLanguage: LanguageCode.FR,
      status: UserStatus.ACTIVE,
      userRoles: { create: { roleId: roleMap.get(RoleType.TEACHER)! } },
    },
  });

  const teacher = await prisma.teacher.upsert({
    where: { userId: teacherUser.id },
    update: {},
    create: {
      userId: teacherUser.id,
      employeeCode: 'TCH-2026-001',
      firstNameAr: 'Ø£Ù…ÙŠØ±Ø©',
      lastNameAr: 'Ø§Ù„Ø·Ø±Ø§Ø¨Ù„Ø³ÙŠ',
      firstNameFr: 'Amira',
      lastNameFr: 'Trabelsi',
      specialization: 'MathÃ©matiques',
      phone: '+216 98 200 001',
    },
  });

  // Parent User & Profile
  const parentUser = await prisma.user.upsert({
    where: { email: 'parent@edumanager.tn' },
    update: {},
    create: {
      email: 'parent@edumanager.tn',
      passwordHash: demoHash,
      firstName: 'Karim',
      lastName: 'Gharbi',
      phone: '+216 98 300 001',
      preferredLanguage: LanguageCode.AR,
      status: UserStatus.ACTIVE,
      userRoles: { create: { roleId: roleMap.get(RoleType.PARENT)! } },
    },
  });

  const parent = await prisma.parent.upsert({
    where: { userId: parentUser.id },
    update: {},
    create: {
      userId: parentUser.id,
      nationalId: '08451239',
      firstNameAr: 'ÙƒØ±ÙŠÙ…',
      lastNameAr: 'Ø§Ù„ØºØ±Ø¨ÙŠ',
      firstNameFr: 'Karim',
      lastNameFr: 'Gharbi',
      phone: '+216 98 300 001',
      address: 'RÃ©sidence Les Jasmins, Ennasr 2, Ariana',
      profession: 'IngÃ©nieur',
    },
  });

  // Student Users & Profiles (2 children linked to Karim Gharbi + 1 unrelated student)
  const studentUser1 = await prisma.user.upsert({
    where: { email: 'student@edumanager.tn' },
    update: {},
    create: {
      email: 'student@edumanager.tn',
      passwordHash: demoHash,
      firstName: 'Samy',
      lastName: 'Gharbi',
      preferredLanguage: LanguageCode.FR,
      status: UserStatus.ACTIVE,
      userRoles: { create: { roleId: roleMap.get(RoleType.STUDENT)! } },
    },
  });

  const student1 = await prisma.student.upsert({
    where: { studentCode: 'STU-2026-001' },
    update: {},
    create: {
      userId: studentUser1.id,
      studentCode: 'STU-2026-001',
      firstNameAr: 'Ø³Ø§Ù…ÙŠ',
      lastNameAr: 'Ø§Ù„ØºØ±Ø¨ÙŠ',
      firstNameFr: 'Samy',
      lastNameFr: 'Gharbi',
      birthDate: new Date('2013-04-14'),
      birthPlace: 'Tunis',
      gender: Gender.MALE,
      address: 'RÃ©sidence Les Jasmins, Ennasr 2, Ariana',
    },
  });

  const student2 = await prisma.student.upsert({
    where: { studentCode: 'STU-2026-002' },
    update: {},
    create: {
      studentCode: 'STU-2026-002',
      firstNameAr: 'ÙŠØ§Ø³Ù…ÙŠÙ†',
      lastNameAr: 'Ø§Ù„ØºØ±Ø¨ÙŠ',
      firstNameFr: 'Yasmine',
      lastNameFr: 'Gharbi',
      birthDate: new Date('2018-09-21'),
      birthPlace: 'Tunis',
      gender: Gender.FEMALE,
      address: 'RÃ©sidence Les Jasmins, Ennasr 2, Ariana',
    },
  });

  const student3 = await prisma.student.upsert({
    where: { studentCode: 'STU-2026-003' },
    update: {},
    create: {
      studentCode: 'STU-2026-003',
      firstNameAr: 'Ù…Ø±ÙŠÙ…',
      lastNameAr: 'Ø§Ù„Ø¬Ø²ÙŠØ±ÙŠ',
      firstNameFr: 'Meriem',
      lastNameFr: 'Jaziri',
      birthDate: new Date('2013-07-02'),
      birthPlace: 'Sfax',
      gender: Gender.FEMALE,
      address: 'CitÃ© El Ghazela, Ariana',
    },
  });

  await prisma.studentParent.upsert({
    where: { studentId_parentId: { studentId: student1.id, parentId: parent.id } },
    update: {},
    create: { studentId: student1.id, parentId: parent.id, relationship: 'FATHER', isPrimary: true },
  });
  await prisma.studentParent.upsert({
    where: { studentId_parentId: { studentId: student2.id, parentId: parent.id } },
    update: {},
    create: { studentId: student2.id, parentId: parent.id, relationship: 'FATHER', isPrimary: true },
  });

  // Staff Accounts (Accountant, Librarian, Driver, Transport Manager, Cafeteria Manager, Discipline Officer, Secretary)
  const staffDefs = [
    { email: 'accountant@edumanager.tn', code: 'STF-2026-001', dept: StaffDepartment.ACCOUNTANT, ar: ['Ø³Ù„ÙŠÙ…', 'Ø¨Ù† Ø¹Ù…Ø±'], fr: ['Salim', 'Ben Amor'], title: 'Comptable Principal' },
    { email: 'librarian@edumanager.tn', code: 'STF-2026-002', dept: StaffDepartment.LIBRARIAN, ar: ['Ù†Ø§Ø¯ÙŠØ©', 'Ø§Ù„Ù…Ù‡Ø°Ø¨ÙŠ'], fr: ['Nadia', 'Mhedhbi'], title: 'Responsable BibliothÃ¨que' },
    { email: 'driver@edumanager.tn', code: 'STF-2026-003', dept: StaffDepartment.BUS_DRIVER, ar: ['ÙØªØ­ÙŠ', 'Ø§Ù„Ù…Ø§Ø¬Ø±ÙŠ'], fr: ['Fathi', 'Mejri'], title: 'Chauffeur Bus Scolaire' },
    { email: 'transport@edumanager.tn', code: 'STF-2026-004', dept: StaffDepartment.TRANSPORT_MANAGER, ar: ['Ù‡Ø´Ø§Ù…', 'Ø§Ù„Ø¹Ø¨ÙŠØ¯ÙŠ'], fr: ['Hichem', 'Abidi'], title: 'Responsable Transport' },
    { email: 'cafeteria@edumanager.tn', code: 'STF-2026-005', dept: StaffDepartment.CAFETERIA_MANAGER, ar: ['Ù…Ù†Ù‰', 'Ø§Ù„Ø³Ø§Ø­Ù„ÙŠ'], fr: ['Mouna', 'Sahli'], title: 'Responsable Cantine' },
    { email: 'discipline@edumanager.tn', code: 'STF-2026-006', dept: StaffDepartment.DISCIPLINE_OFFICER, ar: ['Ø·Ø§Ø±Ù‚', 'Ø§Ù„Ø²ØºÙ„Ø§Ù…ÙŠ'], fr: ['Tarek', 'Zoghlami'], title: 'Surveillant GÃ©nÃ©ral' },
  ];

  const staffByDept = new Map<StaffDepartment, string>();
  for (const s of staffDefs) {
    const u = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        passwordHash: demoHash,
        firstName: s.fr[0],
        lastName: s.fr[1],
        preferredLanguage: LanguageCode.FR,
        status: UserStatus.ACTIVE,
        userRoles: { create: { roleId: roleMap.get(RoleType.STAFF)! } },
      },
    });

    for (const permCode of STAFF_DEPARTMENT_PERMISSIONS[s.dept] ?? []) {
      const pid = permByCode.get(permCode);
      if (pid) {
        await prisma.userPermission.upsert({
          where: { userId_permissionId: { userId: u.id, permissionId: pid } },
          update: { granted: true },
          create: { userId: u.id, permissionId: pid, granted: true },
        });
      }
    }

    const staffRec = await prisma.staff.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        employeeCode: s.code,
        firstNameAr: s.ar[0],
        lastNameAr: s.ar[1],
        firstNameFr: s.fr[0],
        lastNameFr: s.fr[1],
        department: s.dept,
        jobTitle: s.title,
      },
    });
    staffByDept.set(s.dept, staffRec.id);
  }

  // 4. Academic Years
  const year2026 = await prisma.academicYear.upsert({
    where: { name: '2026-2027' },
    update: {},
    create: {
      name: '2026-2027',
      startDate: new Date('2026-09-15'),
      endDate: new Date('2027-06-30'),
      status: AcademicYearStatus.ACTIVE,
      isCurrent: true,
    },
  });

  await prisma.academicYear.upsert({
    where: { name: '2027-2028' },
    update: {},
    create: {
      name: '2027-2028',
      startDate: new Date('2027-09-15'),
      endDate: new Date('2028-06-30'),
      status: AcademicYearStatus.UPCOMING,
      isCurrent: false,
    },
  });

  // 5. Tunisian Education Cycles & Grade Levels
  const cyclesData = [
    { code: 'PRESCOLAIRE', nameAr: 'Ø§Ù„Ø±ÙˆØ¶Ø©', nameFr: 'PrÃ©scolaire', orderIndex: 1, mode: GradingMode.DESCRIPTIVE, max: null, pass: null },
    { code: 'PREPARATOIRE', nameAr: 'Ø§Ù„ØªØ­Ø¶ÙŠØ±ÙŠ', nameFr: 'PrÃ©paratoire', orderIndex: 2, mode: GradingMode.DESCRIPTIVE, max: null, pass: null },
    { code: 'PRIMAIRE', nameAr: 'Ø§Ù„Ø§Ø¨ØªØ¯Ø§Ø¦ÙŠ', nameFr: 'Primaire', orderIndex: 3, mode: GradingMode.NUMERIC, max: 20, pass: 10 },
    { code: 'COLLEGE', nameAr: 'Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯ÙŠ', nameFr: 'CollÃ¨ge', orderIndex: 4, mode: GradingMode.NUMERIC, max: 20, pass: 10 },
    { code: 'LYCEE', nameAr: 'Ø§Ù„Ø«Ø§Ù†ÙˆÙŠ', nameFr: 'LycÃ©e', orderIndex: 5, mode: GradingMode.NUMERIC, max: 20, pass: 10 },
  ];

  const cycleMap = new Map<string, string>();
  const schemeMap = new Map<string, string>();

  for (const c of cyclesData) {
    const cycle = await prisma.educationCycle.upsert({
      where: { code: c.code },
      update: {},
      create: { code: c.code, nameAr: c.nameAr, nameFr: c.nameFr, orderIndex: c.orderIndex },
    });
    cycleMap.set(c.code, cycle.id);

    const existingScheme = await prisma.gradingScheme.findFirst({
      where: { educationCycleId: cycle.id, gradeLevelId: null },
    });
    const scheme =
      existingScheme ??
      (await prisma.gradingScheme.create({
        data: {
          name: `${c.nameFr} Standard`,
          educationCycleId: cycle.id,
          mode: c.mode,
          maximumScore: c.max,
          passingScore: c.pass,
          calculationMethod: c.mode === GradingMode.DESCRIPTIVE ? 'DESCRIPTIVE' : 'WEIGHTED_AVERAGE',
          descriptiveScale:
            c.mode === GradingMode.DESCRIPTIVE
              ? ['ACQUIS', 'EN_COURS_ACQUISITION', 'NON_ACQUIS']
              : undefined,
          components:
            c.mode === GradingMode.NUMERIC
              ? {
                  create: [
                    { code: 'DC', nameAr: 'ÙØ±Ø¶ Ù…Ø±Ø§Ù‚Ø¨Ø©', nameFr: 'Devoir de contrÃ´le', weight: 40, coefficient: 1 },
                    { code: 'DS', nameAr: 'ÙØ±Ø¶ ØªØ£Ù„ÙŠÙÙŠ', nameFr: 'Devoir de synthÃ¨se', weight: 60, coefficient: 2 },
                  ],
                }
              : undefined,
        },
      }));
    schemeMap.set(c.code, scheme.id);
  }

  const levelsData = [
    { code: 'PS-1', cycle: 'PRESCOLAIRE', nameAr: 'Ø§Ù„Ø±ÙˆØ¶Ø© 3-4 Ø³Ù†ÙˆØ§Øª', nameFr: 'Petite/Moyenne Section', orderIndex: 1 },
    { code: 'PREP', cycle: 'PREPARATOIRE', nameAr: 'Ø§Ù„Ø³Ù†Ø© Ø§Ù„ØªØ­Ø¶ÙŠØ±ÙŠØ©', nameFr: 'AnnÃ©e PrÃ©paratoire', orderIndex: 2 },
    { code: 'PRIM-2', cycle: 'PRIMAIRE', nameAr: 'Ø§Ù„Ø³Ù†Ø© Ø§Ù„Ø«Ø§Ù†ÙŠØ© Ø§Ø¨ØªØ¯Ø§Ø¦ÙŠ', nameFr: '2Ã¨me AnnÃ©e Primaire', orderIndex: 3 },
    { code: 'COL-7', cycle: 'COLLEGE', nameAr: 'Ø§Ù„Ø³Ù†Ø© Ø§Ù„Ø³Ø§Ø¨Ø¹Ø© Ø£Ø³Ø§Ø³ÙŠ', nameFr: '7Ã¨me AnnÃ©e de Base', orderIndex: 4 },
    { code: 'LYC-1', cycle: 'LYCEE', nameAr: 'Ø§Ù„Ø³Ù†Ø© Ø§Ù„Ø£ÙˆÙ„Ù‰ Ø«Ø§Ù†ÙˆÙŠ', nameFr: '1Ã¨re AnnÃ©e Secondaire', orderIndex: 5 },
  ];

  const levelMap = new Map<string, string>();
  for (const l of levelsData) {
    const gl = await prisma.gradeLevel.upsert({
      where: { code: l.code },
      update: {},
      create: {
        cycleId: cycleMap.get(l.cycle)!,
        code: l.code,
        nameAr: l.nameAr,
        nameFr: l.nameFr,
        orderIndex: l.orderIndex,
      },
    });
    levelMap.set(l.code, gl.id);
  }

  // 6. Classrooms, Classes, Subjects, Enrollments & Teacher Assignment
  const room101 = await prisma.classroom.upsert({
    where: { code: 'SALLE-101' },
    update: {},
    create: { code: 'SALLE-101', name: 'Salle 101', building: 'Bloc A', capacity: 28 },
  });

  const class7A = await prisma.class.upsert({
    where: {
      academicYearId_gradeLevelId_name: {
        academicYearId: year2026.id,
        gradeLevelId: levelMap.get('COL-7')!,
        name: '7Ã¨me A',
      },
    },
    update: {},
    create: {
      academicYearId: year2026.id,
      gradeLevelId: levelMap.get('COL-7')!,
      classroomId: room101.id,
      name: '7Ã¨me A',
      capacity: 28,
    },
  });

  const classPrim2A = await prisma.class.upsert({
    where: {
      academicYearId_gradeLevelId_name: {
        academicYearId: year2026.id,
        gradeLevelId: levelMap.get('PRIM-2')!,
        name: '2Ã¨me A',
      },
    },
    update: {},
    create: {
      academicYearId: year2026.id,
      gradeLevelId: levelMap.get('PRIM-2')!,
      name: '2Ã¨me A',
      capacity: 25,
    },
  });

  const mathSubject = await prisma.subject.upsert({
    where: { code: 'MATH' },
    update: {},
    create: { code: 'MATH', nameAr: 'Ø§Ù„Ø±ÙŠØ§Ø¶ÙŠØ§Øª', nameFr: 'MathÃ©matiques', defaultCoefficient: 3 },
  });
  const arabicSubject = await prisma.subject.upsert({
    where: { code: 'ARAB' },
    update: {},
    create: { code: 'ARAB', nameAr: 'Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©', nameFr: 'Arabe', defaultCoefficient: 2.5 },
  });
  const frenchSubject = await prisma.subject.upsert({
    where: { code: 'FRAN' },
    update: {},
    create: { code: 'FRAN', nameAr: 'Ø§Ù„ÙØ±Ù†Ø³ÙŠØ©', nameFr: 'FranÃ§ais', defaultCoefficient: 2.5 },
  });

  await prisma.classSubject.upsert({
    where: { classId_subjectId: { classId: class7A.id, subjectId: mathSubject.id } },
    update: {},
    create: { classId: class7A.id, subjectId: mathSubject.id, coefficient: 3, weeklyHours: 4 },
  });

  await prisma.teacherAssignment.upsert({
    where: {
      teacherId_classId_subjectId_academicYearId: {
        teacherId: teacher.id,
        classId: class7A.id,
        subjectId: mathSubject.id,
        academicYearId: year2026.id,
      },
    },
    update: {},
    create: {
      teacherId: teacher.id,
      classId: class7A.id,
      subjectId: mathSubject.id,
      academicYearId: year2026.id,
      isHomeroom: true,
    },
  });

  await prisma.enrollment.upsert({
    where: { studentId_academicYearId: { studentId: student1.id, academicYearId: year2026.id } },
    update: {},
    create: { studentId: student1.id, classId: class7A.id, academicYearId: year2026.id },
  });
  await prisma.enrollment.upsert({
    where: { studentId_academicYearId: { studentId: student2.id, academicYearId: year2026.id } },
    update: {},
    create: { studentId: student2.id, classId: classPrim2A.id, academicYearId: year2026.id },
  });
  await prisma.enrollment.upsert({
    where: { studentId_academicYearId: { studentId: student3.id, academicYearId: year2026.id } },
    update: {},
    create: { studentId: student3.id, classId: class7A.id, academicYearId: year2026.id },
  });

  // 7. Exam Types, Sample Exam & Published Grade, Timetable Slots
  const dcType = await prisma.examType.upsert({
    where: { code: 'DEVOIR_CONTROLE' },
    update: {},
    create: { code: 'DEVOIR_CONTROLE', nameAr: 'ÙØ±Ø¶ Ù…Ø±Ø§Ù‚Ø¨Ø©', nameFr: 'Devoir de contrÃ´le', coefficient: 1 },
  });
  await prisma.examType.upsert({
    where: { code: 'DEVOIR_SYNTHESE' },
    update: {},
    create: { code: 'DEVOIR_SYNTHESE', nameAr: 'ÙØ±Ø¶ ØªØ£Ù„ÙŠÙÙŠ', nameFr: 'Devoir de synthÃ¨se', coefficient: 2 },
  });

  const existingExam = await prisma.exam.findFirst({ where: { classId: class7A.id, subjectId: mathSubject.id } });
  const exam1 =
    existingExam ??
    (await prisma.exam.create({
      data: {
        title: 'Devoir de contrÃ´le NÂ°1 - AlgÃ¨bre',
        term: 'TRIMESTER_1',
        classId: class7A.id,
        subjectId: mathSubject.id,
        teacherId: teacher.id,
        examTypeId: dcType.id,
        gradingSchemeId: schemeMap.get('COLLEGE')!,
        examDate: new Date('2026-11-10'),
        maxScore: 20,
        coefficient: 1,
      },
    }));

  await prisma.grade.upsert({
    where: { studentId_examId: { studentId: student1.id, examId: exam1.id } },
    update: {},
    create: {
      studentId: student1.id,
      examId: exam1.id,
      numericScore: 16.5,
      normalizedOutOf20: 16.5,
      coefficient: 1,
      status: GradeStatus.PUBLISHED,
      enteredById: teacherUser.id,
      publishedById: adminUser.id,
      publishedAt: new Date(),
      comments: 'TrÃ¨s bon travail',
    },
  });

  const slotMon1 = await prisma.timetableSlot.upsert({
    where: {
      dayOfWeek_startTime_endTime: {
        dayOfWeek: DayOfWeek.MONDAY,
        startTime: '08:00',
        endTime: '09:00',
      },
    },
    update: {},
    create: { dayOfWeek: DayOfWeek.MONDAY, startTime: '08:00', endTime: '09:00', label: '08:00 - 09:00' },
  });

  await prisma.timetableEntry.upsert({
    where: {
      academicYearId_classId_slotId: {
        academicYearId: year2026.id,
        classId: class7A.id,
        slotId: slotMon1.id,
      },
    },
    update: {},
    create: {
      academicYearId: year2026.id,
      classId: class7A.id,
      subjectId: mathSubject.id,
      teacherId: teacher.id,
      classroomId: room101.id,
      slotId: slotMon1.id,
    },
  });

  // 8. Finance: Fee Types + Sample Invoice with Partial Payment
  const tuitionFee = await prisma.feeType.upsert({
    where: { code: 'TUITION_T1' },
    update: {},
    create: {
      code: 'TUITION_T1',
      nameAr: 'Ù…Ø¹Ø§Ù„ÙŠÙ… Ø§Ù„Ø¯Ø±Ø§Ø³Ø© - Ø§Ù„Ø«Ù„Ø§Ø«ÙŠ Ø§Ù„Ø£ÙˆÙ„',
      nameFr: 'Frais de scolaritÃ© - Trimestre 1',
      category: FeeCategory.TUITION,
      defaultAmount: 1200,
      isRecurring: true,
    },
  });

  const existingInvoice = await prisma.invoice.findUnique({ where: { invoiceNumber: 'INV-2026-0001' } });
  if (!existingInvoice) {
    const inv = await prisma.invoice.create({
      data: {
        invoiceNumber: 'INV-2026-0001',
        studentId: student1.id,
        academicYearId: year2026.id,
        dueDate: new Date('2026-10-15'),
        subtotal: 1200,
        discountTotal: 0,
        totalAmount: 1200,
        paidAmount: 500,
        balanceDue: 700,
        status: InvoiceStatus.PARTIALLY_PAID,
        items: {
          create: {
            feeTypeId: tuitionFee.id,
            description: 'ScolaritÃ© Trimestre 1 - 7Ã¨me A',
            quantity: 1,
            unitPrice: 1200,
            lineTotal: 1200,
          },
        },
      },
    });

    const pmt = await prisma.payment.create({
      data: {
        invoiceId: inv.id,
        amount: 500,
        method: PaymentMethod.BANK_TRANSFER,
        status: PaymentStatus.CONFIRMED,
        reference: 'VIR-TN-90812',
        recordedById: adminUser.id,
      },
    });

    await prisma.paymentReceipt.create({
      data: {
        paymentId: pmt.id,
        receiptNumber: 'REC-2026-0001',
        snapshot: {
          studentCode: student1.studentCode,
          studentName: 'Samy Gharbi',
          amount: 500,
          currency: 'TND',
          method: 'BANK_TRANSFER',
        },
      },
    });
  }

  // 9. Transport, Library, Cafeteria, Discipline, Announcements
  const driverStaffId = staffByDept.get(StaffDepartment.BUS_DRIVER)!;
  const driver = await prisma.driver.upsert({
    where: { staffId: driverStaffId },
    update: {},
    create: {
      staffId: driverStaffId,
      licenseNumber: 'TN-D-88124',
      licenseExpiry: new Date('2029-12-31'),
    },
  });

  const bus1 = await prisma.vehicle.upsert({
    where: { plateNumber: '215 TUN 4820' },
    update: {},
    create: { plateNumber: '215 TUN 4820', model: 'Mercedes Sprinter School', capacity: 24 },
  });

  const routeNord = await prisma.transportRoute.upsert({
    where: { code: 'ROUTE-ENNASR' },
    update: {},
    create: {
      code: 'ROUTE-ENNASR',
      nameAr: 'Ø®Ø· Ø§Ù„Ù†ØµØ± - Ø§Ù„Ù…Ù†Ø²Ù‡ 6',
      nameFr: 'Ligne Ennasr - El Menzah 6',
      vehicleId: bus1.id,
      driverId: driver.id,
      stops: {
        create: [
          { nameAr: 'Ø§Ù„Ù†ØµØ± 2 - Ø­Ø¯ÙŠÙ‚Ø© Ø§Ù„ÙŠØ§Ø³Ù…ÙŠÙ†', nameFr: 'Ennasr 2 - Parc Les Jasmins', orderIndex: 1, pickupTime: '07:10' },
          { nameAr: 'Ø§Ù„Ù…Ù†Ø²Ù‡ 6 - Ø§Ù„Ù…Ø¯Ø±Ø³Ø©', nameFr: 'El Menzah 6 - Ã‰cole', orderIndex: 2, pickupTime: '07:40' },
        ],
      },
    },
    include: { stops: true },
  });

  if (routeNord.stops[0]) {
    await prisma.studentTransport.upsert({
      where: { studentId_academicYearId: { studentId: student1.id, academicYearId: year2026.id } },
      update: {},
      create: {
        studentId: student1.id,
        routeId: routeNord.id,
        stopId: routeNord.stops[0].id,
        academicYearId: year2026.id,
      },
    });
  }

  // Library Category & Book
  const catCount = await prisma.bookCategory.count();
  if (catCount === 0) {
    const cat = await prisma.bookCategory.create({
      data: { nameAr: 'Ø§Ù„Ø¹Ù„ÙˆÙ… ÙˆØ§Ù„Ø±ÙŠØ§Ø¶ÙŠØ§Øª', nameFr: 'Sciences & MathÃ©matiques' },
    });
    await prisma.book.create({
      data: {
        isbn: '9789973100012',
        titleAr: 'Ø§Ù„Ø±ÙŠØ§Ø¶ÙŠØ§Øª Ù„Ù„Ø³Ù†Ø© Ø§Ù„Ø³Ø§Ø¨Ø¹Ø© Ø£Ø³Ø§Ø³ÙŠ',
        titleFr: 'MathÃ©matiques - 7Ã¨me AnnÃ©e de Base',
        author: 'Centre National PÃ©dagogique',
        categoryId: cat.id,
        subjectId: mathSubject.id,
        gradeLevelId: levelMap.get('COL-7')!,
        copies: {
          create: [{ barcode: 'LIB-MATH-001' }, { barcode: 'LIB-MATH-002' }],
        },
      },
    });
  }

  // Cafeteria Meal
  const mealCount = await prisma.meal.count();
  if (mealCount === 0) {
    await prisma.meal.create({
      data: {
        nameAr: 'ÙˆØ¬Ø¨Ø© Ù…ØªÙˆØ§Ø²Ù†Ø©: ÙƒØ³ÙƒØ³ÙŠ Ø¨Ø§Ù„Ø¯Ø¬Ø§Ø¬ ÙˆØ§Ù„Ø®Ø¶Ø±',
        nameFr: 'Menu Ã‰quilibrÃ©: Couscous Poulet & LÃ©gumes',
        mealType: MealType.LUNCH,
        price: 8.5,
        allergens: ['GLUTEN'],
      },
    });
  }

  // Discipline Category
  const incCatCount = await prisma.incidentCategory.count();
  if (incCatCount === 0) {
    await prisma.incidentCategory.create({
      data: { nameAr: 'ØªØ£Ø®Ø± Ù…ØªÙƒØ±Ø±', nameFr: 'Retards rÃ©pÃ©tÃ©s', defaultSeverity: IncidentSeverity.LOW },
    });
  }

  // Welcome Announcement
  const annCount = await prisma.announcement.count();
  if (annCount === 0) {
    await prisma.announcement.create({
      data: {
        titleAr: 'Ø§Ù†Ø·Ù„Ø§Ù‚ Ø§Ù„Ø³Ù†Ø© Ø§Ù„Ø¯Ø±Ø§Ø³ÙŠØ© 2026-2027',
        titleFr: 'RentrÃ©e Scolaire 2026-2027',
        contentAr: 'ØªØ±Ø­Ø¨ Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø¯Ø±Ø³Ø© Ø¨Ø¬Ù…ÙŠØ¹ Ø§Ù„ØªÙ„Ø§Ù…Ø°Ø© ÙˆØ§Ù„Ø£ÙˆÙ„ÙŠØ§Ø¡ ÙÙŠ Ø§Ù„Ù…Ù†ØµØ© Ø§Ù„Ø±Ù‚Ù…ÙŠØ© Ø§Ù„Ù…ÙˆØ­Ø¯Ø©.',
        contentFr: 'La direction souhaite la bienvenue aux Ã©lÃ¨ves et parents sur le portail EduManager.',
        targetRoles: [RoleType.ADMIN, RoleType.TEACHER, RoleType.STUDENT, RoleType.PARENT, RoleType.STAFF],
        authorId: adminUser.id,
      },
    });
  }

  console.log('EduManager database seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

