# EduManager Technical Architecture

## Architectural Style
EduManager uses a **Modular Monolith** in NestJS (`apps/api`) paired with a feature-based React SPA (`apps/web`), backed by PostgreSQL (Prisma ORM 7), Redis, and S3-compatible private object storage (MinIO locally), fronted by Nginx.

## Security & Authorization Layers
1. **Authentication:** Argon2id password hashing (`memoryCost: 65536`, `timeCost: 3`), HttpOnly + SameSite cookies (`edumanager_access`, `edumanager_refresh`), refresh token rotation backed by `user_sessions`, account lockout after 5 failed attempts, and AES-256-GCM encrypted TOTP MFA secrets.
2. **CSRF Protection:** Double-submit cookie guard (`CsrfGuard`) enforcing `X-CSRF-Token` on state-changing cookie-authenticated requests.
3. **RBAC + Resource-Level Authorization:** `PermissionsGuard` (default-deny) + `PolicyService` checking parent-to-child links (`StudentParent`), teacher class/subject assignments (`TeacherAssignment`), student self-isolation, staff department permission scopes (`STAFF_DEPARTMENT_PERMISSIONS`), and confidential discipline/dietary access.
4. **Audit Logging:** `AuditService` records actor, action, entity, old/new JSON snapshots, IP, and user agent.
