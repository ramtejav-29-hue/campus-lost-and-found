# MongoDB Data Model

## Conventions

- Database: MongoDB; User, Listing, and Claim are implemented as Mongoose models with schema validation and query indexes.
- Collection names below are logical singular model names; MongoDB/Mongoose may pluralize collection names.
- `_id` is MongoDB `ObjectId`; timestamps are UTC BSON dates. Mongoose `timestamps: true` supplies `createdAt` and `updatedAt`.
- Fields marked required are required at creation unless a transition-specific rule says otherwise. Strings are trimmed and bounded. Emails are lowercased before uniqueness checks.
- References use `ObjectId` fields with the referenced model named below. Do not embed user documents or secrets in listings/claims.
- Use schema validation plus service-level checks for ownership, role, state transitions, uniqueness races, and cross-document invariants.

## User collection

One record represents one portal account.

| Field | Type | Required/default | Validation and purpose |
|---|---|---|---|
| `_id` | ObjectId | generated | Account identifier. |
| `fullName` | String | required | Trimmed, 2–100 characters; display name. |
| `email` | String | required | Trim/lowercase; valid email syntax; max 254 characters; unique index. Do not assume an email domain until Sai University specifies one. |
| `passwordHash` | String | required | bcrypt hash only; never accepted as a response or profile update field. Registration accepts a password, validates it, hashes it, and discards the plaintext. |
| `role` | String enum | `student` | Allowed: `student`, `admin`. User-controlled registration/profile updates cannot set this field. Admin role changes use a controlled setup procedure outside public registration. |
| `accountStatus` | String enum | `active` | Allowed: `active`, `suspended`. Suspended users cannot authenticate/use protected endpoints. |
| `tokenVersion` | Number | `0` | Integer >= 0. Included in signed access tokens; incremented on logout/password change to invalidate previously issued tokens. |
| `createdAt` | Date | generated | Creation timestamp. |
| `updatedAt` | Date | generated | Last update timestamp. |

Indexes: unique `{ email: 1 }`; `{ role: 1, accountStatus: 1 }` for administrative queries. Never return `passwordHash` or `tokenVersion` to clients.

## Listing collection

One record represents a lost or found item report. The public listing response is a safe projection that omits `reporterId` where identity is private and never includes account credentials.

| Field | Type | Required/default | Validation and purpose |
|---|---|---|---|
| `_id` | ObjectId | generated | Listing identifier. |
| `reporterId` | ObjectId ref `User` | required | Author/owner; immutable from client input. |
| `title` | String | required | Trimmed, 3–120 characters. |
| `description` | String | required | Trimmed, 10–2,000 characters; avoid asking users to publish sensitive identifiers. |
| `type` | String enum | required | `lost` or `found`; immutable after creation to preserve claim semantics. |
| `category` | String enum | required | `electronics`, `id_cards`, `books_stationery`, `bags`, `clothing_accessories`, `keys`, `water_bottles`, `sports`, `other`. |
| `locationDescription` | String | required | Trimmed, 2–160 characters; landmark/free-text place description used by the location filter. |
| `campusBuilding` | String | required | Canonical building code/name from a configurable building directory; max 100 characters. This is the dedicated exact-match campus-building filter. The official Sai University building list is pending confirmation and must not be invented. |
| `campusBuildingOther` | String | conditional | Required only when the canonical building value is `OTHER`; trimmed, max 100 characters. |
| `occurredAt` | Date | required | Date/time item was lost/found; reject dates more than one day in the future; stored in UTC. |
| `image` | Embedded object or null | `null` | Optional `{ storageKey: String, mimeType: String enum, sizeBytes: Number }`; MIME allowlist `image/jpeg`, `image/png`, `image/webp`; size 1 byte–5 MiB. Public responses expose a safe served URL, not `storageKey` or local filesystem paths. |
| `status` | String enum | `open` | Allowed: `open`, `resolved`, `removed`. `removed` is soft-delete and excluded from public search. |
| `approvedClaimId` | ObjectId ref `Claim` or null | `null` | Conditional guard set while a claim is approved; prevents reopening after an approved claim. |
| `isSampleData` | Boolean | `false` | Marks fictional development seed records for clear identification. |
| `resolvedAt` | Date or null | `null` | Set when status becomes `resolved`; clear only when an authorized reopen occurs. |
| `createdAt` | Date | generated | Creation timestamp. |
| `updatedAt` | Date | generated | Last update timestamp. |

Category values are an application contract; additional categories require a documented update. Keep the campus building allowlist in configuration so an approved list can be supplied without changing the schema. Its source and official names/codes are pending confirmation from Sai University; do not fabricate values. The `OTHER` value may be used with `campusBuildingOther` while preserving a stable filter value.

Indexes: `{ status: 1, type: 1, createdAt: -1 }`, `{ status: 1, category: 1, campusBuilding: 1, createdAt: -1 }`, `{ reporterId: 1, createdAt: -1 }`, and `{ status: 1, locationDescription: 1 }`. A text index over `title`, `description`, and `locationDescription` may support keyword search; query behavior and language/tokenization should be validated against MongoDB version and expected demo data. Do not accept user-supplied Mongo operators in filters.

### Listing state transitions

| Current | Allowed next state | Actor and conditions |
|---|---|---|
| `open` | `resolved` | Owner/admin; also set by successful claim approval. |
| `open` | `removed` | Owner/admin; soft removal. Reject removal while a claim approval is being processed; preserve claims. |
| `resolved` | `open` | Owner/admin only when no approved claim remains valid; clear `resolvedAt`. |
| `resolved` | `removed` | Owner/admin. |
| `removed` | `open` | Admin only, after confirming no approved claim; restoration is an explicit admin action. |
| `removed` | `resolved` | Not allowed. |

Invalid transitions return `409 Conflict`. Listing type cannot be changed after creation. Updates use allowlisted fields only; `reporterId`, status, claim records, and timestamps cannot be overwritten by an ordinary listing update.

## Claim collection

One record represents one user's claim to a found item. Claim contents are private to the claimant, listing owner, and administrators.

| Field | Type | Required/default | Validation and purpose |
|---|---|---|---|
| `_id` | ObjectId | generated | Claim identifier. |
| `listingId` | ObjectId ref `Listing` | required | Must reference an existing `found`, `open` listing when submitted. Immutable. |
| `claimantId` | ObjectId ref `User` | required | Authenticated submitter; derived from token, never trusted from request body. Immutable. |
| `message` | String | required | Trimmed, 20–1,000 characters; claimant explains evidence/identifying details. Do not expose publicly. |
| `status` | String enum | `pending` | Allowed: `pending`, `approved`, `rejected`, `withdrawn`. |
| `reviewerId` | ObjectId ref `User` or null | `null` | Set to listing owner or admin who reviews. |
| `reviewNote` | String or null | `null` | Optional private note, max 500 characters; visible only to claimant, owner, admins. |
| `reviewedAt` | Date or null | `null` | Set for approval/rejection; null for pending/withdrawn. |
| `createdAt` | Date | generated | Submission timestamp. |
| `updatedAt` | Date | generated | Last update timestamp. |

Indexes: `{ listingId: 1, status: 1, createdAt: -1 }`, `{ claimantId: 1, createdAt: -1 }`, `{ reviewerId: 1, status: 1 }`. Enforce at most one *pending* claim per `{ listingId, claimantId }` with a partial unique index on those fields where `status: "pending"` (and repeat the check transactionally/service-side to handle races). A claimant may submit a new claim after a prior claim is rejected or withdrawn. Only one approved claim is allowed per listing; approval checks and updates must be atomic, using a transaction where supported or a conditional update with conflict handling.

### Claim state transitions

| Current | Allowed next state | Actor and conditions |
|---|---|---|
| `pending` | `approved` | Listing owner or admin; listing must still be open and found, and no other claim may be approved. Resolves the listing. |
| `pending` | `rejected` | Listing owner or admin; record reviewer and optional private note. |
| `pending` | `withdrawn` | Claimant only. |
| `approved`, `rejected`, `withdrawn` | — | Terminal. A new claim after rejection/withdrawal creates a new record. |

## Relationships and deletion policy

- `Listing.reporterId` → `User._id` (many listings per user).
- `Claim.claimantId` → `User._id` (many claims per user).
- `Claim.listingId` → `Listing._id` (many claims per listing).
- `Claim.reviewerId` → `User._id` (zero or one reviewer per reviewed claim).
- User account deletion is outside scope. Listings are soft-removed, and claims are retained for auditability. Do not cascade-delete claims when a listing is removed.

## Sample data plan

The repeatable development seed operation creates 12 varied listings (10 open), mixing `lost`/`found`, categories, and dates, with no images by default. Until the campus directory is confirmed, it uses `OTHER` with non-campus-specific sample descriptions. It uses fictional account data, no real contact information, fixed seed keys, and is idempotent. It refuses production mode and refuses remote databases unless explicitly enabled for a verified development database. Sample listing records satisfy the minimum 10-item requirement.
