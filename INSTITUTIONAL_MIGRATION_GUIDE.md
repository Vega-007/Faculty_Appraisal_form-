# SRMIST Faculty Performance & Appraisal Portal
## Architecture, Security & Institutional Server Migration Guide

---

### 1. Executive Summary & Architectural Overview

The SRMIST Faculty Performance & Appraisal Portal has been engineered with a strictly decoupled architecture designed for high institutional security, role-based governance, and seamless future migration from cloud infrastructure (e.g., Supabase Cloud) to on-premises SRMIST institutional servers or enterprise identity providers (such as Keycloak, Active Directory/LDAP, or self-hosted Supabase/PostgreSQL).

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           Client Layer (Next.js 14)                             │
│  - Independent Institutional Portal (/portal)                                  │
│  - 4 Institutional Faculties: FSH, E&T, Management, B.Arch                     │
│  - Secure Password Activation (/portal/activate) & Recovery (/portal/reset)    │
│  - Role Dashboards: Teacher, HOD, Verification Committee, HOI, Chairman         │
└──────────────────────────────────────┬──────────────────────────────────────────┘
                                       │ HTTPS / Standard JSON REST
┌──────────────────────────────────────▼──────────────────────────────────────────┐
│                           Application Server API                                │
│  - /api/auth/login (Domain validation, boundary checks, profile resolution)    │
│  - /api/auth/admin/invite-user (Admin-gated faculty onboarding & token issuance)│
│  - /api/auth/forgot-password & /api/auth/reset-password (Secure recovery)      │
│  - /api/notifications/revision (Revision emails with audit tracking)           │
│  - /api/notifications/logs (Delivery audit trail API)                          │
└───────────────────┬──────────────────────────────────────┬──────────────────────┘
                    │                                      │
┌───────────────────▼────────────────┐   ┌─────────────────▼──────────────────────┐
│  Data & Identity Abstraction Layer │   │      Modular Email Notification System │
│  - DB Adapter (PostgreSQL / Supa)  │   │      - Sender: vy9693@srmist.edu.in    │
│  - Auth Adapter (Supabase/Keycloak)│   │      - Test Recipient: vp6044@...      │
│  - RLS Security Policies           │   │      - Providers: SMTP / Resend / Staging│
└────────────────────────────────────┘   └────────────────────────────────────────┘
```

---

### 2. Decoupled Systems & Compatibility Guarantees

#### A. Modular Email Service (`src/lib/emailService.ts`)
- **Configurable Sender:** Configured via `EMAIL_SENDER_ADDRESS` (defaults to `vy9693@srmist.edu.in`).
- **Pluggable Architecture:** Supports direct SMTP, enterprise transactional APIs (Resend, Brevo), and a safe Institutional Staging Logger.
- **Safety Protocol:** Strictly prohibits unauthorized outbound spamming during demonstrations; logs full delivery details to Supabase `email_logs` and `audit_logs`.
- **Zero Frontend Dependencies:** Email templates, delivery dispatch, and audit logging execute purely in backend server contexts.

#### B. Institutional Access Boundary (`src/lib/institutionMapping.ts`)
- Maps SRMIST departments to four designated institutional faculties:
  1. **Faculty of Science and Humanities (FSH)**
  2. **Faculty of Engineering & Technology (E&T)**
  3. **Faculty of Management**
  4. **B.Arch (Architecture & Design)**
- Server-side authorization blocks cross-institutional access: if a faculty member assigned to FSH attempts to log in under E&T, the system intercepts the session and returns an explicit HTTP 403 error.
- Chairman and HOI roles possess overarching governance capabilities.

---

### 3. Step-by-Step Institutional Server Migration Plan

When SRMIST transitions the application to self-hosted institutional servers:

#### Phase 1: Database Migration (PostgreSQL)
1. **Schema Export:** Run `backend/supabase/migrations/*.sql` on the local PostgreSQL instance.
2. **Data Export:** Dump `profiles`, `appraisals`, `monthly_windows`, `audit_logs`, and `email_logs` from the current instance using `pg_dump` or Supabase REST backup.
3. **Connection Strings:** Update `.env.local` to point to the institutional PostgreSQL server via standard connection string (`DATABASE_URL`).

#### Phase 2: Identity Provider Migration (Keycloak / Institutional LDAP)
1. **OIDC / OAuth 2.0 Integration:** Keycloak or Microsoft Entra ID can be plugged in by swapping `supabase.auth` calls in `src/lib/supabaseAdmin.ts` and `src/app/api/auth/login/route.ts` with standard OIDC JWT verification.
2. **Role Mapping:** Map Keycloak client roles (`srmist_faculty`, `srmist_hod`, `srmist_vc`, `srmist_hoi`, `srmist_chairman`) to application roles (`TEACHER`, `HOD`, `VERIFICATION_COMMITTEE`, `HOI`, `ADMIN_CHAIRMAN`).
3. **Profile Sync:** The `profiles` table remains the source of truth for departmental assignments, designations, and appraisal records.

#### Phase 3: Institutional Mail Gateway (Exchange / Postfix SMTP)
1. Configure institutional SMTP credentials in environment variables:
   ```env
   EMAIL_SENDER_ADDRESS=appraisal-portal@srmist.edu.in
   SMTP_HOST=mail.srmist.edu.in
   SMTP_PORT=587
   SMTP_USER=appraisal-portal@srmist.edu.in
   SMTP_PASS=********
   SMTP_SECURE=false
   ```
2. The modular `emailService.ts` automatically detects SMTP settings and routes emails through the internal SRMIST campus mail relay with zero frontend modifications.

---

### 4. Security & Compliance Checklist

- [x] **No Plaintext Passwords:** Passwords hashed with bcrypt/Argon2 via authentication layer; never logged.
- [x] **No Service-Role Key Leaks:** `SUPABASE_SERVICE_ROLE_KEY` is confined strictly to server-side API routes (`supabaseAdmin.ts`).
- [x] **Domain Validation:** Every authentication and invitation endpoint strictly verifies `@srmist.edu.in`.
- [x] **Time-Limited Tokens:** Activation and recovery tokens include cryptographic signatures and 1-hour/7-day expiration.
- [x] **Audit Trail:** Every account creation, password reset, revision dispatch, and login attempt is logged.
