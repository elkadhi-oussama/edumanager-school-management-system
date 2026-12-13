export const PERMISSIONS_CATALOG = [
  // Users & Roles
  { code: 'users.read', module: 'users', description: 'View user accounts' },
  { code: 'users.manage', module: 'users', description: 'Create, update, deactivate users and assign permissions' },
  { code: 'roles.manage', module: 'roles', description: 'Manage roles and permission matrices' },

  // School Settings & Audit
  { code: 'settings.read', module: 'settings', description: 'View school settings' },
  { code: 'settings.manage', module: 'settings', description: 'Update school settings' },
  { code: 'audit.read', module: 'audit', description: 'View system audit logs' },

  // People
  { code: 'students.read', module: 'students', description: 'View student profiles' },
  { code: 'students.create', module: 'students', description: 'Register new students' },
  { code: 'students.update', module: 'students', description: 'Update student profiles and enrollments' },
  { code: 'parents.read', module: 'parents', description: 'View parent profiles' },
  { code: 'parents.manage', module: 'parents', description: 'Create/update parents and link children' },
  { code: 'teachers.read', module: 'teachers', description: 'View teachers' },
  { code: 'teachers.manage', module: 'teachers', description: 'Create/update teachers and assignments' },
  { code: 'staff.read', module: 'staff', description: 'View staff accounts' },
  { code: 'staff.manage', module: 'staff', description: 'Create/update staff accounts' },

  // Academics & Timetable
  { code: 'academics.read', module: 'academics', description: 'View academic years, cycles, levels, classes, subjects' },
  { code: 'academics.manage', module: 'academics', description: 'Manage academic years, cycles, levels, classes, subjects' },
  { code: 'timetable.read', module: 'timetable', description: 'View timetables' },
  { code: 'timetable.manage', module: 'timetable', description: 'Manage timetable slots and entries' },

  // Attendance
  { code: 'attendance.read', module: 'attendance', description: 'View attendance records' },
  { code: 'attendance.record', module: 'attendance', description: 'Record daily or session attendance' },
  { code: 'attendance.justify', module: 'attendance', description: 'Submit absence justifications' },
  { code: 'attendance.review', module: 'attendance', description: 'Approve or reject absence justifications' },

  // Exams & Grades
  { code: 'exams.read', module: 'exams', description: 'View exams' },
  { code: 'exams.manage', module: 'exams', description: 'Create and manage exams' },
  { code: 'grades.read', module: 'grades', description: 'View grades and report cards' },
  { code: 'grades.create', module: 'grades', description: 'Enter draft grades' },
  { code: 'grades.publish', module: 'grades', description: 'Publish grades and modify published grades' },
  { code: 'grading.configure', module: 'grades', description: 'Configure grading schemes and components' },

  // Finance & Payments
  { code: 'finance.read', module: 'finance', description: 'View invoices, payments, and balances' },
  { code: 'finance.create_invoice', module: 'finance', description: 'Create and issue invoices' },
  { code: 'finance.record_payment', module: 'finance', description: 'Record cash/bank/check payments' },
  { code: 'finance.pay_online', module: 'finance', description: 'Initiate online invoice payment' },
  { code: 'finance.manage_fees', module: 'finance', description: 'Manage fee types, discounts, scholarships' },

  // Transport & GPS
  { code: 'transport.read', module: 'transport', description: 'View routes, stops, and student transport info' },
  { code: 'transport.manage', module: 'transport', description: 'Manage vehicles, drivers, routes, stops, subscriptions, maintenance' },
  { code: 'transport.trip_update', module: 'transport', description: 'Start/end trips, mark boarding attendance, send GPS pings' },
  { code: 'transport.track', module: 'transport', description: 'View live bus GPS locations during active trips' },

  // Library
  { code: 'library.read', module: 'library', description: 'Search and view library catalog' },
  { code: 'library.manage', module: 'library', description: 'Manage books, categories, copies, and fines' },
  { code: 'library.borrow', module: 'library', description: 'Issue and return book loans' },

  // Cafeteria
  { code: 'cafeteria.read', module: 'cafeteria', description: 'View weekly menus and meal prices' },
  { code: 'cafeteria.order', module: 'cafeteria', description: 'Order meals for students' },
  { code: 'cafeteria.manage', module: 'cafeteria', description: 'Manage menus, meals, orders, subscriptions, and inventory' },
  { code: 'cafeteria.dietary_read', module: 'cafeteria', description: 'View restricted student dietary & allergy requirements' },

  // Discipline
  { code: 'discipline.read', module: 'discipline', description: 'View authorized discipline records' },
  { code: 'discipline.create', module: 'discipline', description: 'Log behavioral incidents' },
  { code: 'discipline.manage', module: 'discipline', description: 'Manage actions, internal notes, and resolve incidents' },
  { code: 'discipline.respond', module: 'discipline', description: 'Submit parent response to notified incident' },

  // E-Learning & Assignments
  { code: 'elearning.read', module: 'elearning', description: 'View assigned courses, lessons, assignments, quizzes' },
  { code: 'elearning.manage', module: 'elearning', description: 'Create courses, sections, lessons, assignments, quizzes and grade work' },
  { code: 'elearning.submit', module: 'elearning', description: 'Submit assignments, attempt quizzes, track progress' },

  // Communication & Reports
  { code: 'communication.read', module: 'communication', description: 'View announcements, messages, and notifications' },
  { code: 'communication.send', module: 'communication', description: 'Send messages and announcements' },
  { code: 'requests.submit', module: 'communication', description: 'Submit parent requests to administration' },
  { code: 'requests.manage', module: 'communication', description: 'Review and resolve parent requests' },
  { code: 'reports.read', module: 'reports', description: 'View analytics and generate reports' },
] as const;

export const ROLE_PERMISSIONS_MAP: Record<string, string[]> = {
  ADMIN: PERMISSIONS_CATALOG.map((p) => p.code),
  TEACHER: [
    'settings.read',
    'students.read',
    'academics.read',
    'timetable.read',
    'attendance.read',
    'attendance.record',
    'exams.read',
    'exams.manage',
    'grades.read',
    'grades.create',
    'elearning.read',
    'elearning.manage',
    'discipline.create',
    'library.read',
    'communication.read',
    'communication.send',
    'reports.read',
  ],
  STUDENT: [
    'settings.read',
    'academics.read',
    'timetable.read',
    'attendance.read',
    'exams.read',
    'grades.read',
    'elearning.read',
    'elearning.submit',
    'library.read',
    'cafeteria.read',
    'communication.read',
  ],
  PARENT: [
    'settings.read',
    'students.read',
    'academics.read',
    'timetable.read',
    'attendance.read',
    'attendance.justify',
    'exams.read',
    'grades.read',
    'finance.read',
    'finance.pay_online',
    'transport.read',
    'transport.track',
    'cafeteria.read',
    'cafeteria.order',
    'discipline.read',
    'discipline.respond',
    'elearning.read',
    'communication.read',
    'communication.send',
    'requests.submit',
  ],
  STAFF: ['settings.read', 'communication.read'],
};

export const STAFF_DEPARTMENT_PERMISSIONS: Record<string, string[]> = {
  SECRETARY: [
    'students.read',
    'students.create',
    'students.update',
    'parents.read',
    'parents.manage',
    'academics.read',
    'timetable.read',
    'attendance.read',
    'attendance.review',
    'communication.read',
    'communication.send',
    'requests.manage',
  ],
  ACCOUNTANT: [
    'students.read',
    'parents.read',
    'finance.read',
    'finance.create_invoice',
    'finance.record_payment',
    'finance.manage_fees',
    'reports.read',
    'communication.read',
  ],
  LIBRARIAN: [
    'students.read',
    'library.read',
    'library.manage',
    'library.borrow',
    'communication.read',
  ],
  TRANSPORT_MANAGER: [
    'students.read',
    'parents.read',
    'transport.read',
    'transport.manage',
    'transport.track',
    'transport.trip_update',
    'communication.read',
    'communication.send',
  ],
  BUS_DRIVER: [
    'transport.read',
    'transport.trip_update',
    'communication.read',
  ],
  CAFETERIA_MANAGER: [
    'students.read',
    'cafeteria.read',
    'cafeteria.manage',
    'cafeteria.dietary_read',
    'communication.read',
  ],
  DISCIPLINE_OFFICER: [
    'students.read',
    'parents.read',
    'attendance.read',
    'attendance.review',
    'discipline.read',
    'discipline.create',
    'discipline.manage',
    'communication.read',
    'communication.send',
  ],
};
