# EduManager Testing & Verification Plan

## Automated Test Suites
1. **API Security & Business Logic (`apps/api/src/security/authorization.spec.ts`):**
   - Parent isolation across unrelated children
   - Student denied grade creation/modification
   - Teacher denied grade entry for unassigned classes
   - Accountant denied academic management & Bus Driver denied financial endpoints
   - Duplicate payment webhook idempotency rejection
   - Partial payment balance calculation & overpayment rejection
   - Historical academic year report card accessibility
   - Timetable slot conflict detection
   - GPS restriction to active `IN_PROGRESS` trips & safe unconfigured handling
2. **API HTTP Integration (`apps/api/test/app.e2e-spec.ts`):**
   - Supertest tests over NestJS `AppModule` verifying 200, 401, and 403 responses
3. **Frontend Bilingual RTL/LTR (`apps/web/src/i18n/rtl.test.tsx`):**
   - Verifies French (`dir="ltr"`) and Arabic (`dir="rtl"`) switching and localized UI strings
4. **End-to-End (`apps/web/e2e/edumanager.spec.ts`):**
   - Playwright browser spec for RTL/LTR login verification against a running Vite/API stack
