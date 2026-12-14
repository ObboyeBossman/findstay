# Release R1 — Cumulative Automated Regression, Migration & Isolation Report (`S1-17-T1` & `S1-17-T3`)

- **Story:** [S1-17: Final Testing & Release R1](../scrum/sprint-01/stories/S1-17/README.md)
- **Tasks Covered:** [`S1-17-T1`](../scrum/sprint-01/stories/S1-17/tasks/S1-17-T1.md) (cumulative `R1` automated regression suite) & [`S1-17-T3`](../scrum/sprint-01/stories/S1-17/tasks/S1-17-T3.md) (cross-owner isolation & clean Flyway migrations from scratch)
- **Branch / Base:** `dev` (all 16 product stories `S1-01`–`S1-16` landed prior to run)
- **Date (UTC):** 2026-11-28
- **Environment Notes:**
  - PostgreSQL `16.4-alpine` via Testcontainers (fresh database spun up from scratch, zero mocks, zero H2).
  - Local workstation JDK is Java 25.0.3 (`javac --release 21`), so `mvn test` was run with `-DargLine="-Dnet.bytebuddy.experimental=true"` to allow Spring Boot 3.3.5's Byte Buddy 1.14.19 `@MockBean` in `PlatformHealthApiTest`; CI runs on Java 21 where plain `mvn test` passes directly.

---

## 1. Executive Summary (`S1-17-T1`)

| Verification Suite | Command | Result |
| :--- | :--- | :---: |
| **API full regression + Modulith + `@Req` + Flyway** | `(cd api && mvn test -DargLine="-Dnet.bytebuddy.experimental=true")` | **186 / 186 passed** (38 classes, 0 failures, 0 errors, 0 skipped, 56.4 s) |
| **Web unit / domain helper tests** | `node --test web/tests/*.test.mjs` | **28 / 28 passed** (0 failures, 0 skipped) |
| **Design-token guard (zero hard-coded visual literals)** | `npm run lint:theme` | **PASS** (`theme-guard: OK`) |
| **Web TypeScript strict check** | `npm run typecheck` | **PASS** (`tsc --noEmit`, 0 errors) |
| **Web production bundle** | `npm run build` | **PASS** (1,598 modules built cleanly) |
| **Sprint progress showcase build** | `npm run build:showcase` | **PASS** (built cleanly) |

### 1.1 API Regression Breakdown (38 Test Classes, 186 Tests)

| Domain / Guard | Test Classes | Tests | Result |
| :--- | :--- | :---: | :---: |
| **End-to-End 7-Step Walkthrough & Migration Gate (`S1-17`)** | `Sprint1AcceptanceWalkthroughIntegrationTest` | 2 | PASS |
| **Spring Modulith Boundaries (`C5`)** | `ModulithStructureTest` (10 modules verified, 0 cycles) | 1 | PASS |
| **Requirement Traceability (`S1-01-T12`)** | `RequirementTaggingTest` (0 unlabelled/blank tests) | 3 | PASS |
| **DB Harness & Takoradi Seeds (`S1-01-T9`, `S1-13-T3`)** | `ThrowawayDatabaseHarnessTest`, `TakoradiReferenceDataMigrationTest` | 8 | PASS |
| **Shared Platform, Health & Security (`S1-01`, `S1-04`, `S1-06`)** | `GlobalExceptionHandlerTest`, `DomainEventPublisherTest`, `PlatformHealthApiTest`, `UuidV7GeneratorTest`, `BackgroundJobsTest`, `JsonConventionsTest`, `MoneyTest`, `AccessGuardInterceptorTest`, `ObjectAccessTest`, `OrgScopeTest`, `RequireHttpsTest`, `SecurityHeadersTest`, `SecurityJwtValidationTest`, `SecurityMatrixAndProbesIntegrationTest`, `GhanaTimeTest`, `SafeInputValidationTest` | 91 | PASS |
| **Identity & Profile (`S1-04`, `S1-05`)** | `IdentityProvisioningIntegrationTest`, `ProfileUpdateValidationTest`, `UserProfileProtectionIntegrationTest` | 13 | PASS |
| **Organisations & Staff (`S1-07`)** | `OrganizationAndOrgScopeIntegrationTest`, `StaffManagementIntegrationTest`, `CrossOrganizationIsolationIntegrationTest` | 5 | PASS |
| **Permanent Activity Log (`S1-08`)** | `AuditModuleIntegrationTest` (including `findstay_app` SQLSTATE `42501` on `UPDATE`/`DELETE`/`TRUNCATE`) | 3 | PASS |
| **Media & Private Documents (`S1-09`)** | `MediaModuleIntegrationTest` | 4 | PASS |
| **Notifications (`S1-10`)** | `NotificationModuleIntegrationTest` | 4 | PASS |
| **Verification, Ghana Card Crypto & Act 843 Consent (`S1-11`, `S1-12`)** | `GhanaCardCryptoServiceTest`, `GhanaCardEncryptionIntegrationTest`, `VerificationModuleIntegrationTest`, `ConsentAndPrivacyIntegrationTest` | 27 | PASS |
| **Listings & Takoradi Catalog (`S1-13`)** | `ListingModuleIntegrationTest` | 4 | PASS |
| **Availability Calendar & `btree_gist` Concurrency (`S1-14`)** | `AvailabilityModuleIntegrationTest` (including 2-thread concurrent overlap race) | 4 | PASS |
| **Admin Review Queue, Users & Platform Settings (`S1-15`, `S1-16`)** | `AdminReviewIntegrationTest`, `AdminOperationsIntegrationTest` | 5 | PASS |

---

## 2. End-to-End 7-Step Sprint 1 Walkthrough Verification

Executed automatically against real PostgreSQL 16 in [`Sprint1AcceptanceWalkthroughIntegrationTest.java`](../../api/src/test/java/com/findstay/testing/Sprint1AcceptanceWalkthroughIntegrationTest.java):

1. **Step 1 (Sign-up & Act 843 Consent — `S1-04`, `S1-11`):** Public `GET /api/v1/privacy-notice` returns policy version `1` and Ghana Data Protection Act, 2012 (Act 843); Owner 1 provisions via `/api/v1/auth/provision` and records consent (`POST /api/v1/me/consents`) with PostgreSQL `inet` IP capture; `requiresConsent` transitions `true → false`.
2. **Step 2 (Company Space & Staff — `S1-07`):** Owner 1 updates auto-created company to *Demo Apartments Ltd*; invites Staff 1; public preview works without auth; Staff 1 accepts and is promoted from `GUEST` to `STAFF` via domain event.
3. **Step 3 (Verification & Admin Approval — `S1-12`, `S1-09`, `S1-15`):** Owner 1 presigns 3 private documents (`GHANA_CARD`, `OWNERSHIP_PROOF`, `GTA_LICENCE`) and submits `GHA-987654321-0`; API masks to `GHA-******321-0` and DB stores AES-256-GCM ciphertext; Staff 1 receives `403` attempting to view private verification docs; Admin sees case in `/api/v1/admin/reviews` and approves.
4. **Step 4 (Listing, Pesewas, Photos & Calendar Block — `S1-13`, `S1-09`, `S1-14`):** Owner 1 creates *Demo Apartment* (`ONE_BEDROOM_APARTMENT`, Takoradi Beach Road) with 2 units (`25000` & `40000` exact integer GHS pesewas), attaches 2 promoted WebP photos, blocks `[2026-12-15, 2026-12-20)` on Unit 1 (overlapping `[2026-12-18, 2026-12-22)` rejected `409 CONFLICT` by PostgreSQL `btree_gist`), and submits (`DRAFT → PENDING_REVIEW`, hidden `404` publicly).
5. **Step 5 (Admin Approval & Owner Alerts — `S1-15`, `S1-10`):** Admin approves listing → `ACTIVE`; anonymous `GET /api/v1/properties/{id}` returns `200 OK` (`ownerVerified=true`, `fromPricePesewas=25000`, zero private owner email/phone/Ghana Card leakage); Owner 1's `/api/v1/me/notifications` contains both `VERIFICATION_APPROVED` and `LISTING_APPROVED`.
6. **Step 6 (User Suspension/Restoration & Immutable Audit Log — `S1-16`, `S1-08`):** Admin suspends Staff 1 with mandatory reason → immediate `403` block on protected API; Admin restores Staff 1 → immediate `200` access restored; `GET /api/v1/admin/audit-logs` returns `verification.approved`, `listing.approved`, `user.suspended`, and `user.restored`; DB role `findstay_app` is blocked with PostgreSQL SQLSTATE `42501` on `UPDATE` and `DELETE` against `audit.audit_log`.
7. **Step 7 (Cross-Owner Isolation — `S1-07`, `S1-17-T3`):** Owner 2 (*Anaji Bay Villas*) sees `[]` on `/api/v1/owner/properties`, `404` on Owner 1's property, `404` on Owner 1's unit calendar and block creation, `404` on Owner 1's private verification and media signed-URL endpoints, and `[]` querying Owner 1's property photos on `/api/v1/owner/media`.

---

## 3. Flyway Schema & Seed Verification From Scratch (`S1-17-T3`)

All **18** Sprint 1 migrations (`V1_01` through `V1_18`) applied cleanly in order on an empty PostgreSQL 16 database with `success = true` (note: original task title referenced `V1_01–V1_19`, and Sprint 1 completed all 34 tables, grants, and reference seeds cleanly within `V1_01–V1_18` with no `V1_19` needed):

- **Schemas created (9/9):** `identity`, `organization`, `media`, `verification`, `listing`, `availability`, `audit`, `notification`, `admin`.
- **Reference seeds verified:**
  - `listing.accommodation_type`: 7 active R1 types (`V1_13`).
  - `listing.billing_period`: 4 seeded, only `NIGHTLY` active (`V1_13`).
  - `listing.area`: 12 active Takoradi areas (`V1_18`).
  - `listing.amenity`: 13 active amenities (`V1_18`).
  - `notification.notification_template`: 24 active templates across all 10 Sprint 1 events (`V1_17`).
  - `identity.permission`: ≥20 module-prefixed permission codes mapped to `GUEST`, `OWNER`, `STAFF`, `ADMIN` (`V1_16`).
  - `admin.platform_setting`: ≥3 seeded keys (`privacy.policy_version = '1'`, dark flags default `'false'`, `V1_13`).

---

## 4. Remaining Human / Live-Environment Release Gates (`S1-17-T2`, `T4`, `T5`, `T6`)

The following live-environment and stakeholder tasks remain `Todo` and require operator/stakeholder execution outside local automated testing:

- [ ] **`S1-17-T2`:** Promote `dev` → `staging` and run the click-by-click [Sprint 1 Acceptance Walkthrough](../testing/acceptance-walkthrough-sprint-1.md) with two pilot property owners on `findstay-web-staging.obboyebossman.workers.dev` & `findstay-api-staging.onrender.com`.
- [ ] **`S1-17-T4`:** Take pre-release PostgreSQL backup on production and verify restore readiness per [`database-backup-and-restore.md`](../operations/database-backup-and-restore.md).
- [ ] **`S1-17-T5`:** Tag Release `v0.1.0-R1`, merge to `main`, deploy production Cloudflare Workers & Render API, and verify `/actuator/health`, `/actuator/info`, and `/api/v1/health` smoke checks.
- [ ] **`S1-17-T6`:** Conduct the Sprint 1 Review demo with the Product Owner and record Sprint 1 Retrospective action items.
