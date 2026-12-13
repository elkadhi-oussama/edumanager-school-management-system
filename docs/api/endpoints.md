# EduManager REST API Specification (`/api/v1`)

Swagger OpenAPI documentation is automatically served at `/api/docs` when running the API server.

## Endpoint Groups
- `/api/v1/health` — Public service health check
- `/api/v1/auth/*` — Login, refresh, logout, forgot/reset password, `/me`, language preferences, TOTP MFA setup & enable
- `/api/v1/users`, `/api/v1/roles`, `/api/v1/school-settings`, `/api/v1/audit`
- `/api/v1/students`, `/api/v1/parents`, `/api/v1/teachers`, `/api/v1/staff`
- `/api/v1/academics/*` — Academic years, cycles, grade levels, classrooms, classes, subjects, enrollments
- `/api/v1/attendance/*` — Batch recording, parent justifications, justification review
- `/api/v1/grading-schemes`, `/api/v1/exams`, `/api/v1/grades`, `/api/v1/students/:id/report-cards`
- `/api/v1/timetable/*` — Slots & conflict-checked timetable entries
- `/api/v1/finance/*`, `/api/v1/invoices`, `/api/v1/payments`, `/api/v1/payments/webhook/:provider`
- `/api/v1/transport/*` — Vehicles, maintenance, drivers, routes, stops, subscriptions, trips, boarding, GPS tracking
- `/api/v1/library/*` — Categories, books, copies, borrow/return loans
- `/api/v1/cafeteria/*` — Meals, weekly menus, orders, inventory, stock movements, restricted dietary requirements
- `/api/v1/discipline/*` — Confidential incident categories, incidents, actions, internal notes, parent responses
- `/api/v1/elearning/*` — Courses, sections, lessons, private attachments, assignments, submissions, quizzes, attempts
- `/api/v1/communication/*`, `/api/v1/reports/*`
