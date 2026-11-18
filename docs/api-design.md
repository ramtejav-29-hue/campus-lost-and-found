# REST API Design

## Conventions

- Base path: `/api/v1`; JSON request/response bodies unless an image is uploaded as `multipart/form-data`.
- Authentication: signed JWT in an HttpOnly cookie. All state-changing cookie-authenticated requests require a CSRF token and same-origin/allowed-Origin check. Cookies use `SameSite=Strict`, `Secure` in production, and `HttpOnly`. Logout increments the user's `tokenVersion`, invalidating issued tokens, and clears the cookie.
- The API returns safe projections: never return `passwordHash`, JWT secrets/tokens in JSON, storage keys/local upload paths, or private claim content to unauthorized callers.
- Use ISO-8601 UTC date strings on the wire. IDs are MongoDB ObjectId strings.
- List endpoints use `page` (default 1) and `limit` (default 20, maximum 50); return `items` and `pagination: { page, limit, totalItems, totalPages }`. Sort newest first by `createdAt`, then `_id` for stable ordering. Invalid page/limit returns `422`.
- Query parameters are explicitly parsed and allowlisted. Never pass raw query objects to MongoDB.
- Campus-building values are read from a configurable allowlist. The official Sai University list is pending confirmation; do not hard-code invented building names. Confirm and populate the configuration before enabling production use of that filter.

## Access labels

- **Public:** no login required; only safe, open listing data is returned.
- **Student:** valid authenticated active student account required.
- **Owner:** authenticated user must own the relevant listing/claim.
- **Owner or admin:** authenticated listing owner or `admin` role.
- **Admin:** authenticated account with `role=admin` and active status.

Every protected route must perform authorization at the server. A caller changing an ID in a URL/body must not gain access to another user's records. Registration never accepts a role field.

## Endpoint catalog

| Method and path | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Report API readiness; returns 200 only while MongoDB is connected, otherwise 503. Actual path: `/api/v1/health`. |
| `POST /auth/register` | Public | Create a student account; always assigns role `student`. |
| `POST /auth/login` | Public | Verify credentials and set access cookie. |
| `GET /auth/csrf` | Student or admin | Issue a signed CSRF token for the current authenticated session. |
| `POST /auth/logout` | Student or admin | Revoke existing credentials by incrementing token version and clear cookie. |
| `GET /auth/me` | Student or admin | Retrieve the current account's safe profile. |
| `GET /users/me` | Student or admin | Compatibility alias to retrieve the current account's safe profile. |
| `PATCH /users/me` | Student or admin | Update allowlisted profile fields (currently `fullName` only). |
| `GET /config/campus-buildings` | Public | Return the configured canonical building options. Defaults to `OTHER` until the university list is confirmed. |
| `GET /listings` | Public | Search/filter open listings; supports pagination. |
| `POST /listings` | User | Create a lost/found listing; accepts JSON or multipart form with optional `image` file. |
| `GET /listings/:listingId` | Public / conditional | Retrieve an open listing publicly; owner/admin may retrieve their own/any listing, including non-open records. |
| `PATCH /listings/:listingId` | Owner or admin | Update allowed descriptive fields and optionally replace/remove an image; no owner/type/status reassignment through this endpoint. |
| `DELETE /listings/:listingId` | Owner or admin | Soft-remove by moving to `removed`; no physical deletion. |
| `PATCH /listings/:listingId/status` | Owner or admin; admin to restore removed | Perform an allowed listing state transition. |
| `POST /listings/:listingId/claims` | User | Submit a claim to an open found listing. |
| `GET /claims/:claimId` | Claimant, listing owner, or admin | Retrieve private claim details. |
| `PATCH /claims/:claimId/review` | Listing owner or admin | Approve or reject a pending claim; approval resolves listing. |
| `PATCH /claims/:claimId/withdraw` | Claimant | Withdraw own pending claim. |
| `GET /users/me/dashboard` | Student | Paginated own listings and own claims with summary counts. |
| `GET /admin/dashboard` | Admin | Basic aggregate counts and recent activity. |
| `GET /admin/listings` | Admin | Search/manage all listings including non-open states. |
| `PATCH /admin/listings/:listingId` | Admin | Update allowlisted listing fields or status according to transition rules. |
| `GET /admin/claims` | Admin | Search/manage claims, including all statuses. |
| `GET /admin/statistics` | Admin | Basic counts grouped by listing type/status, claim status, and category. |

## Request and response examples

Examples use fictional values. Responses are abbreviated where noted.

### Registration, login, and logout

`POST /api/v1/auth/register`

```json
{
  "fullName": "Sample Student",
  "email": "sample.student@example.edu",
  "password": "Example-only-passphrase-42"
}
```

Return `201 Created` with a safe account object; never echo the password or hash. Registration always creates a `student`, and any submitted `role` is rejected:

```json
{
  "user": {
    "id": "665000000000000000000001",
    "fullName": "Sample Student",
    "email": "sample.student@example.edu",
    "role": "student"
  }
}
```

`POST /api/v1/auth/login` accepts `{ "email": "sample.student@example.edu", "password": "Example-only-passphrase-42" }`, returns `200` with `{ "user": { "id": "...", "fullName": "Sample Student", "email": "sample.student@example.edu", "role": "student" } }`, and sets the HttpOnly cookie. Invalid credentials return the same generic `401` message to avoid account enumeration.

`POST /api/v1/auth/logout` requires the cookie and CSRF protection; returns `204 No Content`, revokes existing tokens for that account, and clears the cookie.

After login, `GET /api/v1/auth/csrf` returns `200 { "csrfToken": "<opaque-token>" }` and sets a matching SameSite CSRF cookie readable by the same-origin client. The client sends the token in an `X-CSRF-Token` header on protected state-changing requests. The server verifies the cookie/header match and token signature bound to the authenticated subject. The signing key is a separate environment secret (`CSRF_SECRET`); it must be added to local environment configuration before implementation, with only a placeholder in `.env.example`. Login/registration also enforce same-origin/allowed-Origin checks because a CSRF token is not yet available.

### User profile

`GET /api/v1/auth/me` returns `200 { "user": { "id": "...", "fullName": "Sample Student", "email": "sample.student@example.edu", "role": "student" } }`. `GET /api/v1/users/me` is retained as a compatibility alias for this safe profile response.

`PATCH /api/v1/users/me` accepts only `{ "fullName": "Updated Sample Name" }`; extra/protected properties such as `role`, `email`, `passwordHash`, and `tokenVersion` are rejected. Returns `200` with the updated safe profile.

### Create and search listings

`POST /api/v1/listings` JSON body (omit `image` for no upload). Until the official building directory is confirmed, use the configured `OTHER` building value and provide `campusBuildingOther`:

```json
{
  "title": "Blue notebook",
  "description": "Blue ruled notebook with a geometric cover.",
  "type": "found",
  "category": "books_stationery",
  "locationDescription": "Study area near the main entrance",
  "campusBuilding": "<confirmed-building-code>",
  "occurredAt": "2026-11-14T09:30:00.000Z"
}
```

With an image, send the same text fields as `multipart/form-data` and attach the file under `image`. The server validates file size/type and generates its own storage name. Success returns `201` with `{ "listing": { "id": "...", "title": "Blue notebook", "type": "found", "category": "books_stationery", "locationDescription": "Study area near the main entrance", "campusBuilding": "<confirmed-building-code>", "occurredAt": "2026-11-14T09:30:00.000Z", "status": "open", "imageUrl": null, "createdAt": "..." } }`.

`GET /api/v1/listings?keyword=notebook&category=books_stationery&location=study&campusBuilding=<confirmed-building-code>&type=found&page=1&limit=20` combines filters. `keyword` searches title/description/location; `location` searches the location description; `campusBuilding` is an exact canonical filter; `type` accepts `lost` or `found`; `category` must be an allowed category. `status` is not accepted on the public endpoint: it returns only `open` listings. Success:

```json
{
  "items": [{ "id": "...", "title": "Blue notebook", "type": "found", "category": "books_stationery", "campusBuilding": "<confirmed-building-code>", "status": "open" }],
  "pagination": { "page": 1, "limit": 20, "totalItems": 1, "totalPages": 1 }
}
```

`GET /api/v1/listings/:listingId` returns a safe listing. Open listings are public; a non-open listing is visible only to its owner/admin. Unknown IDs and inaccessible non-open records return `404` to avoid confirming private record existence.

### Update and remove listings

`PATCH /api/v1/listings/:listingId` accepts a subset of editable descriptive fields, for example `{ "title": "Blue notebook found" }`. Editable fields: `title`, `description`, `category`, `locationDescription`, `campusBuilding`, `campusBuildingOther`, `occurredAt`, and `removeImage: true` to clear an existing image. A multipart `image` file replaces the current image; it cannot be combined with `removeImage`. `type`, `reporterId`, `status`, and timestamps cannot be changed here. Success returns `200` with `{ "listing": { "id": "...", "title": "Blue notebook found", "status": "open" } }`.

`DELETE /api/v1/listings/:listingId` is a soft-delete to `removed`; success returns `200 { "listing": { "id": "...", "status": "removed" } }`. Reject if a claim approval is concurrently finalizing; preserve claims and uploaded-file audit policy.

`PATCH /api/v1/listings/:listingId/status` accepts `{ "status": "resolved" }`, `{ "status": "open" }` to reopen a resolved listing, or admin-only restore to `open` from `removed`, subject to the data-model transition table. Returns the updated safe listing; invalid transitions return `409`.

Admin listing management uses `GET /api/v1/admin/listings?status=removed&type=lost&page=1&limit=20` and `PATCH /api/v1/admin/listings/:listingId` with allowlisted fields/status; all state changes still obey the same workflow rules.

### Claims and review

`POST /api/v1/listings/:listingId/claims` accepts `{ "message": "The inside cover has my handwritten initials and a label." }`; claimant identity is derived from the authenticated account. Success returns `201 { "claim": { "id": "...", "listingId": "...", "status": "pending", "createdAt": "..." } }`. It is not valid for lost, closed, removed, or self-owned listings; duplicate pending claims conflict.

`GET /api/v1/claims/:claimId` returns the private claim object only to claimant, listing owner, or admin. Example: `{ "claim": { "id": "...", "listingId": "...", "claimantId": "...", "message": "...", "status": "pending", "reviewNote": null, "createdAt": "..." } }`.

`PATCH /api/v1/claims/:claimId/review` accepts `{ "status": "approved", "reviewNote": "The described identifying detail matched." }` or `{ "status": "rejected", "reviewNote": "The described detail did not match." }`. Only listing owner/admin may review; only pending claims may transition. Success returns `200` with the updated claim. Approval also resolves the listing atomically. If another claim is already approved or the listing is no longer open, return `409` and leave both records unchanged.

`PATCH /api/v1/claims/:claimId/withdraw` is claimant-only and applies only to `pending`; returns `200` with `{ "claim": { "id": "...", "status": "withdrawn" } }`.

`GET /api/v1/admin/claims?status=pending&page=1&limit=20` returns paginated admin-visible claim data. Non-admin access is forbidden.

### Dashboards and statistics

`GET /api/v1/users/me/dashboard?page=1&limit=20` returns the caller's own listings and submitted claims, plus pending claims submitted against found listings they own (`claimsToReview`). Each collection is independently paginated, with a pagination object, plus counts:

```json
{
  "listings": { "items": [], "pagination": { "page": 1, "limit": 20, "totalItems": 0, "totalPages": 0 } },
  "claims": { "items": [], "pagination": { "page": 1, "limit": 20, "totalItems": 0, "totalPages": 0 } },
  "claimsToReview": { "items": [], "pagination": { "page": 1, "limit": 20, "totalItems": 0, "totalPages": 0 } },
  "summary": { "openListings": 0, "resolvedListings": 0, "pendingClaims": 0, "approvedClaims": 0 }
}
```

`claimsToReview` contains only claims on listings owned by the caller and can be reviewed with `PATCH /api/v1/claims/:claimId/review`; private claim fields are visible only under the claim access rules above.

`GET /api/v1/admin/dashboard` returns aggregate counts and a small recent-activity list; `GET /api/v1/admin/statistics?from=2026-01-01&to=2026-12-31` returns counts grouped by listing type/status, category, and claim status for the optional UTC date range. Both are admin-only. Statistics contain counts, not private claim messages or personal contact information.

## Validation and error contract

All errors use a consistent shape, for example:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "One or more fields are invalid.",
    "details": [{ "field": "type", "message": "Must be lost or found." }]
  }
}
```

`details` is omitted when it could disclose sensitive information. Map statuses consistently:

| HTTP status | Meaning / examples |
|---|---|
| `400 Bad Request` | Malformed JSON. |
| `401 Unauthorized` | Missing/expired/revoked token, invalid credentials. |
| `403 Forbidden` | Authenticated caller lacks role/ownership; CSRF/origin check failure. |
| `404 Not Found` | No record or intentionally concealed private record. |
| `409 Conflict` | Duplicate email/pending claim, invalid state transition, listing no longer claimable, concurrent approval conflict. |
| `413 Payload Too Large` | Image exceeds 5 MiB or request body limit. |
| `422 Unprocessable Entity` | Upload MIME type/signature is invalid, field validation fails, or input is semantically invalid. |
| `422 Unprocessable Entity` | Field validation failure or semantically invalid input. Invalid object IDs also return `404` to avoid record enumeration. |
| `429 Too Many Requests` | Rate limit exceeded. |
| `500 Internal Server Error` | Unexpected server failure; generic public message and server-side request ID/logging only. |
| `503 Service Unavailable` | Database or required service unavailable. |

## Validation and security rules

- Validate request body/query/path using explicit schemas and allowlists; reject unknown protected fields and MongoDB operator-shaped input.
- Registration: trim name/email, normalize email, enforce valid email and password policy (minimum 12 characters; do not trim or log password), hash with bcryptjs, and handle unique-email races as `409`.
- Login responses must not reveal whether an email exists. Rate-limit registration/login and authenticated write operations.
- Sign JWTs with a secret from environment configuration, explicit algorithm/audience/issuer, expiry, subject and token version. Never store or commit production secrets. Check account active status and token version on protected requests.
- Use the signed CSRF token plus origin validation for every state-changing cookie-authenticated request. Do not enable broad credentialed CORS; same-origin deployment is preferred. Add `CSRF_SECRET` to environment setup before implementation and keep it distinct from `JWT_SECRET`.
- Set Helmet headers, secure cookie options in production, request/body size limits, and central error handling. Do not return stack traces, database errors, password hashes, or file system paths.
- Uploads: accept only JPEG/PNG/WebP after MIME and file-signature checks, max 5 MiB, generated filename, safe serving path, and no executable content. Replaced/removed image files are retained as audit artifacts; add a reviewed retention cleanup process before deployment.
- Apply ownership checks in service/controller logic before updates; do not rely on hidden UI controls. Use atomic conditional updates/transactions for competing claim approvals and listing transitions.
- Keep claim messages and reviewer notes private; avoid collecting phone numbers or unnecessary personal data. Use fictional seeded examples.
- Log security-relevant events without passwords, tokens, claim messages, or unnecessary personal data.

## Postman coverage plan (minimum eight cases)

1. Successful registration (201, role is `student`).
2. Invalid registration input or duplicate email (422/409).
3. Successful login and logout (cookie set, then credential revoked/cleared).
4. Public listing retrieval and combined search filters, including campus building (200, paginated).
5. Successful listing creation and owner update; verify invalid field update is rejected.
6. Unauthorized protected request (401) and authenticated non-admin admin-route request (403).
7. Successful claim submission against an open found listing (201); invalid lost/self/closed listing claim rejected.
8. Listing owner/admin approval or rejection; invalid transition/second approval returns 409.
9. User dashboard returns only the authenticated user's records; admin dashboard/statistics require admin.
10. Invalid/oversized/unsupported image upload rejected (422/413/415).

Use a local Postman environment with placeholder base URL and test accounts created only in a development database. Never put real credentials in the collection or commit a secret environment export.
