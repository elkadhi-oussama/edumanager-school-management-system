# OWASP ASVS & Tunisian Data Protection Notes

- **Password Storage:** Argon2id (`apps/api/src/auth/auth.service.ts`)
- **Cookie Security:** `httpOnly: true`, configurable `COOKIE_SECURE` and `COOKIE_SAME_SITE`, rotating refresh tokens hashed with SHA-256 in `user_sessions`
- **Access Control:** Default-deny `PermissionsGuard` + `PolicyService` resource checks on every protected route
- **Payment Security (PCI DSS):** Zero card numbers or CVVs stored; Konnect gateway adapter with HMAC-SHA256 webhook verification (`crypto.timingSafeEqual`) and transaction idempotency checks
- **File Security:** `StorageService` validates MIME type, size limit, blocks executable extensions and MZ/ELF/shebang magic bytes, stores privately in S3/MinIO, and issues time-limited signed URLs
- **Children's Data (Tunisia Law 2004-63):** Strict confidential isolation for `discipline_incidents` and `dietary_requirements`
