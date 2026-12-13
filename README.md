# EduManager — School Management System

A bilingual School Management ERP designed for educational institutions in Tunisia, supporting Arabic (RTL) and French (LTR).

EduManager brings essential school administration workflows together in one platform, from student management and academic operations to finance, transportation, and communication.

## Key Features

- **Dashboard:** Overview of school activities and administrative information.
- **People Management:** Manage students, parents, teachers, and staff.
- **Academic Management:** Academic years, education cycles, grade levels, classes, and subjects.
- **Attendance:** Manage and monitor student attendance.
- **Exams & Grades:** Exam scheduling, grading, and academic results.
- **Timetable:** Manage class schedules and teacher assignments.
- **Finance:** Fee management, invoices, payments, and receipts.
- **Transportation:** Manage buses, routes, drivers, and GPS tracking integration.
- **Library:** Book catalog and library operations.
- **Cafeteria:** Meal and cafeteria management.
- **Discipline:** Record and manage student incidents.
- **User Management:** Role-based permissions and access control.
- **Audit Logs:** Track important administrative activities.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| UI | Tailwind CSS, Radix UI |
| State & Data | TanStack Query, React Hook Form, Zod |
| Backend | NestJS 11, TypeScript |
| API | REST API, Swagger |
| Database | PostgreSQL 16, Prisma ORM 7 |
| Infrastructure | Docker Compose, Redis 7, MinIO, Nginx |
| Testing | Jest, Supertest, Vitest, Testing Library, Playwright |

## Languages

- Arabic — Right-to-Left (RTL)
- French — Left-to-Right (LTR)

## Project Setup

### 1. Clone the repository

```bash
git clone https://github.com/elkadhi-oussama/edumanager-school-management-system
cd edumanager
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Update the environment variables in `.env` before starting the application.

### 3. Start infrastructure services

```bash
docker compose up -d postgres redis minio minio-init
```

### 4. Install dependencies

```bash
npm install
```

### 5. Generate Prisma Client and prepare the database

```bash
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
```

### 6. Start the application

Run the backend:

```bash
npm run dev:api
```

Run the frontend in another terminal:

```bash
npm run dev:web
```

### Local URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3000/api/v1 |
| Swagger API Docs | http://localhost:3000/api/docs |

## External Integrations

### Online Payments

Supports integration with Konnect Tunisia.

Configure the required payment credentials in `.env` to enable payment operations.

### GPS Transportation Tracking

Supports integration with Traccar or a compatible GPS hardware bridge.

Live tracking requires a configured provider and authorized GPS updates.

## Testing & Build

Build the project:

```bash
npm run build
```

Run API tests:

```bash
npm run test:api
```

Run API end-to-end tests:

```bash
npm run test:api:e2e
```

Run frontend tests:

```bash
npm run test:web
```

## Security Notes

- Never commit `.env` files or real credentials.
- Use unique, strong secrets and passwords.
- Replace development credentials and default settings before any production deployment.
- Use fictional data in public demonstrations.
- Configure payment and GPS integrations with valid credentials before enabling them.

## Project Status

EduManager is an ongoing software development project. Features and integrations may evolve as development continues.

---

**EduManager — School Management, Simplified.**
