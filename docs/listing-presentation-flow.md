# Listing Module — Presentation Flow

**Purpose:** Speaking order and script for the Wednesday presentation on the FindStay listing
module. Backend and database are explained **before** frontend, so the panel sees how data is
modelled and enforced before anything is shown on screen. Target slot: **10–15 minutes**
(about 13 minutes of material plus buffer).

**Scope covered:** stories `S1-13` (Create Properties, Rooms & Prices) and `S1-15` (Admin
Review & Listing Approval), plus the parts of `S1-09` (photos) and `S1-12` (verification) that
the listing flow depends on.

---

## 1. Speaking order (do not reshuffle)

| # | Section | Time | Goal |
| :--- | :--- | ---: | :--- |
| 1 | Opening: what the listing module owns | 1:00 | Set scope; one sentence per story |
| 2 | Database: the `listing` schema | 2:30 | 9 tables, why the `listing` read model exists |
| 3 | Domain rules & guards | 2:00 | Verified-owner gate, OrgScope, pesewas money |
| 4 | Owner journey through the API | 2:30 | Draft → units → photos → submit |
| 5 | Moderation & the status lifecycle | 2:30 | Admin decisions, audit trail, owner alerts |
| 6 | Public catalog reads | 1:30 | Anonymous search against the projection |
| 7 | Frontend surfaces | 2:30 | Owner editor, guest browse, admin queue |
| 8 | Testing & wrap-up | 1:30 | What the integration test proves; close |
| | **Total** | **≈ 14:00** | |

**Golden rule for the room:** every frontend claim must trace back to something already shown
in sections 2–6. If a panel question lands on UI detail, answer it and pull the discussion
back to the API contract.

---

## 2. Section scripts

### 1 — Opening (1:00)

Say: "The listing module is where FindStay turns a verified owner's building into a bookable,
publicly visible listing. Two stories delivered it: S1-13 lets owners create properties, rooms
and prices; S1-15 lets admins review and approve what gets published."

Key files: `docs/scrum/sprint-01/stories/S1-13/README.md`, `S1-15/README.md`.

### 2 — Database: the `listing` schema (2:30)

Say: "Everything starts in migration `V1_08__listing.sql`, which builds the whole `listing`
schema. Nine tables, and each one earns its place:"

- `property` — the owner's physical place; carries `status` (DRAFT → PENDING_REVIEW →
  CORRECTIONS_REQUESTED → ACTIVE / REJECTED, plus PAUSED and SUSPENDED), indexed by
  organisation, status and town.
- `unit` — a bookable room inside the property; `rate_plan` prices it per `billing_period`
  (Sprint 1 enforces NIGHTLY).
- `amenity` + `property_amenity` — many-to-many features of the place.
- `property_photo` — references document IDs owned by the media module; a property holds at
  most 10 photos.
- `area` — Takoradi neighbourhoods (seeded in S1-13-T3, extended by V1_18).
- `listing` — the deliberate star of the slide: a **denormalised public read model** written
  when a listing is approved, with indexes on status, town, area and from-price and a GIN
  index over amenities. Sprint 2 search and booking read it without ever joining into the
  module's internal tables.
- `listing_status_history` (S1-15-T2) — one row per moderation decision, so every approval,
  rejection or suspension is replayable.

Talking point: "Money is stored as integer pesewas (`from_price_pesewas`); cedis only exist at
the presentation edge. Timestamps are UTC."

### 3 — Domain rules & guards (2:00)

Say: "The service layer enforces four rules before any write succeeds." Walk the guards in
`ListingService.java`:

1. `requireVerifiedOrganization` — an owner whose organisation is not verified (S1-12) cannot
   even create a draft. This is the anti-scam gate.
2. `requireAccessibleProperty` — every access goes through `OrgScope`; a staff member of one
   organisation cannot touch another organisation's property.
3. `requireEditable` — only DRAFT and CORRECTIONS_REQUESTED properties accept edits; once
   submitted, the listing is locked for review.
4. `computeSubmissionBlockers` — the submission checklist; missing photo, unit, rate plan or
   description blocks submit with a precise reason list.

Cross-module seams to name-drop: `VerificationReviewApi`, `MediaServiceApi`,
`OrganizationAccessApi` — the listing module never reaches into another module's internals,
only public `api` packages.

### 4 — Owner journey through the API (2:30)

Say: "Here is the owner's life as HTTP." Walk `ListingController` top-down:

1. `POST /api/v1/owner/properties` (`createProperty`) — creates the draft after the verified
   gate; reference data for the form comes from `GET /api/v1/catalog/reference`.
2. `POST /owner/properties/{id}/units` (`addUnit`), then `PATCH`/`DELETE` on the unit — rooms
   and nightly `rate_plan` prices in pesewas.
3. `PUT /owner/properties/{id}/photos` (`syncPhotos`) — photos were uploaded to Cloudflare R2
   by the S1-09 media module; the listing module only stores document IDs (max 10).
4. `GET /owner/properties/{id}/preview` — the owner sees exactly what guests will see.
5. `POST /owner/properties/{id}/submit` (`submitProperty`) — blockers checked, status flips to
   PENDING_REVIEW, editing locks.

Transition: "At this point the owner has done everything they can. The next move belongs to an
admin — which is the moderation story."

### 5 — Moderation & the status lifecycle (2:30)

Say: "S1-15 keeps the decision logic in the admin module and the listing state in the listing
module — connected through the `ListingModerationApi` seam." Walk `AdminReviewService` calling
`approveAndPublish` / `requestCorrections` / `rejectListing` / `suspendListing` /
`restoreListing`:

- Approve writes the public projection (`upsertPublicProjection`), stamps `publishedAt`, and
  the listing becomes ACTIVE — instantly visible in the catalog.
- Every decision writes `listing_status_history`, an audit record via `AuditRecorder`, and
  notifies the owner through the notification module (`S1-15-T3` hooks).
- `CORRECTIONS_REQUESTED` sends the property back to the owner unlocked; PAUSED and RESUME are
  owner-side; SUSPENDED is admin-side for policy violations.

Draw on the whiteboard or point at the diagram: DRAFT → PENDING_REVIEW → ACTIVE with
CORRECTIONS_REQUESTED looping back and PAUSED/SUSPENDED hanging off ACTIVE.

### 6 — Public catalog reads (1:30)

Say: "Guests never touch the internal tables." The anonymous endpoints `GET
/api/v1/properties/search`, `/properties/featured` and `/properties/{propertyId}` read the
denormalised `listing` row set filtered to ACTIVE (`listActiveListings`,
`findActiveListingByPropertyId`). Highlight the `PublicListingProjection` record: flat fields,
no entity leakage, `ownerVerified` carried so the UI can badge verified owners.

### 7 — Frontend surfaces (2:30)

Say: "Only now the screens — because each one is just a client of the contracts above."

- Owner: `OwnerListingsPage` → `PropertyEditorPage` (units, amenities, R2 photo upload) →
  preview (`PropertyDetailPage`), all in `web/src/features/listing/` with a typed `api.ts`.
- Guest: `GuestHomePage` search and featured cards hit the public catalog endpoints.
- Admin: `AdminAreaPage` approval queue and review screen (S1-15-T4) call the admin decision
  endpoints.
- Money handling lives in `pricing.ts` — `parseCedisToPesewas` guarantees no float drift.

### 8 — Testing & wrap-up (1:30)

Say: "The proof is one integration test." `ListingModuleIntegrationTest` runs the full
lifecycle: unverified owners rejected, submission validation, pesewas exactness, review lock,
pause/resume, catalog visibility — plus cross-organisation isolation. On the web side,
`listing.test.mjs` pins the pesewas conversion and the submission checklist. Close with: "The
module is delivered end to end: schema, guards, owner journey, moderation, catalog, screens —
and Sprint 2 search/booking already has its read model waiting."

---

## 3. Cheat sheet (keep next to the presenter)

| Fact | Value |
| :--- | :--- |
| Schema / tables | `listing`, 9 tables (+ 2 lookups from V1_03) |
| Migration | `api/src/main/resources/db/migration/V1_08__listing.sql` (V1_13, V1_18 seeds) |
| Public statuses | DRAFT, PENDING_REVIEW, CORRECTIONS_REQUESTED, ACTIVE, PAUSED, SUSPENDED, REJECTED |
| Owner endpoints | 13 (`/api/v1/owner/properties...`) |
| Public endpoints | 4 (`/catalog/reference`, `/properties/search`, `/properties/featured`, `/properties/{id}`) |
| Moderation decisions | approve, corrections, reject, suspend, restore |
| Max photos | 10 per property |
| Money | integer pesewas, NIGHTLY billing period in Sprint 1 |
| Backend story | S1-13 (T2–T6), S1-15 (T2–T5) — all Done |
| Integration test | `ListingModuleIntegrationTest` (4 scenarios) |
| Web tests | `web/tests/listing.test.mjs` (pesewas, checklist) |
