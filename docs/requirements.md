# Project Requirements

## Project

**Campus Lost and Found Portal** is a B.Tech individual project for Sai University. It is a full-stack web application using HTML5, CSS3, vanilla JavaScript, Node.js, Express.js, MongoDB, Git, and GitHub. This document records the agreed functional and technical scope for implementation and academic review.

## Users and access

- A visitor can browse active listings and search/filter them.
- A registered user can register, log in, log out, manage their profile, report lost or found items, manage their own listings, submit claims on found items, and review claims on their own found listings.
- An administrator can manage all listings and claims and view basic portal statistics.
- Every new account receives the `student` role. The `admin` role is assigned only through a controlled administrative setup process; public registration cannot select it.
- Protected endpoints require a valid authenticated identity. Admin endpoints require both authentication and the `admin` role. Owners may manage their own records; knowing or guessing a record ID does not grant access.

## Functional requirements

1. Support account registration, login, and logout.
2. Protect user operations and restrict administration operations to admins.
3. Allow a user to create a lost or found listing with an optional image.
4. Allow listing retrieval and owner-authorized update and removal.
5. Search active listings by keyword, category, location description, listing type, and campus building. Filters can be combined.
6. Let an authenticated user submit a claim for an open found listing. The listing owner or an admin can approve or reject a pending claim. A claimant can withdraw their own pending claim.
7. Provide a user dashboard showing the authenticated user's listings and claims.
8. Provide an admin dashboard with listing management, claim management, and basic counts/statistics.
9. Include at least 10 distinct sample item records for development/demo use. Seed data must be clearly identified as sample data and must not contain real people's contact information.
10. Include campus-building filtering as the additional feature. Keep the canonical building directory configurable. Its official names/codes are pending confirmation against Sai University's campus directory; do not invent names. Confirm the source/list before populating the configuration or sample data.
11. Provide a responsive desktop and mobile interface in later implementation phases.
12. Include a Postman collection with at least eight API cases covering successful operations, invalid inputs, retrieval, updates, claim submission, and unauthorized access.
13. Validate inputs, apply security controls, and return errors through centralized error handling.
14. Provide a GitHub README, deployment instructions, project documentation, and report content in the official Sai University format, including an accurate AI-use disclosure.

## Data and workflow rules

- Collections: `User`, `Listing`, and `Claim`; relationships use MongoDB ObjectId references.
- Listing types are `lost` and `found`. Only `found` listings accept claims.
- Listing statuses are `open`, `resolved`, and `removed`. Removal is a soft-delete state so records and claims remain auditable.
- Claim statuses are `pending`, `approved`, `rejected`, and `withdrawn`.
- Claim review is limited to the listing owner or an admin. A claimant cannot review their own claim.
- Approving a claim resolves its listing. Only one claim may be approved for a listing; approval must fail if another claim is already approved or the listing is no longer open.
- A pending claim can be approved/rejected by an authorized reviewer or withdrawn by its claimant. Approved, rejected, and withdrawn claims are terminal. To make a new attempt, a claimant may submit a new claim after a prior claim was rejected or withdrawn; only one pending claim per user/listing pair is allowed at a time.
- Reopening a resolved listing is allowed only for its owner or an admin. A removed listing is terminal for ordinary users; admins may restore it to `open` only when there is no approved claim.
- Users see public listing information, not another user's email or password hash. Claim details are visible to the claimant, listing owner, and admins only.
- Account deletion is out of this phase's scope. Admin/user removal of a listing is soft removal.

## Technical and quality requirements

- Use the approved stack; serve the frontend and `/api/v1` API from Express unless deployment constraints later require separate origins.
- Use Mongoose schemas and database indexes for validation, uniqueness, and frequent listing/claim lookups. Application-level authorization and workflow validation remain mandatory; schema validation alone is insufficient.
- Store password hashes only, using bcryptjs. Never return hashes, JWT secrets, or internal upload paths in API responses.
- Use short-lived signed JWT access credentials in HttpOnly cookies, secure in production, with SameSite protection and explicit CSRF/origin protection for state-changing cookie-authenticated requests. Logout revokes existing credentials by advancing the user's token version and clears the cookie.
- Restrict uploads by size and allowed image MIME type; use generated storage names and never trust a client-provided path or filename.
- Paginate list endpoints with a default page size of 20 and a maximum of 50. Return total count and page metadata.
- Use consistent JSON error responses and do not expose stack traces or database internals to clients.
- Keep secrets in local environment configuration, excluded from Git. Do not commit real credentials or personally identifiable sample data.

## Acceptance checklist

- [x] Registration creates a `student`, duplicate email is rejected, login succeeds/fails appropriately, and logout revokes credentials.
- [x] Protected and admin-only routes enforce authentication, role, and record ownership.
- [x] Listing creation supports lost/found type and optional validated image; CRUD/search filters work, including the configurable building filter. Only `OTHER` is enabled until the official campus directory is confirmed.
- [x] Claims follow the specified access rules and state transitions, including one approved claim per listing.
- [x] User and admin dashboards return only their permitted data and aggregate statistics.
- [x] A repeatable development seed creates 12 fictional sample records and is tested for idempotency.
- [x] The Postman collection contains more than eight requests across the required success/error paths.
- [x] Validation, security controls, centralized errors, responsive layouts, and core API behavior are implemented. Automated checks cover server-side behavior; a cross-browser visual review remains a release check.
- [x] README, deployment guide, technical documentation, and report draft with AI-use disclosure are prepared. Transfer the draft into Sai University's official report template when supplied.
- [ ] Verify the live Atlas connection from a network environment with outbound Atlas access; this workspace's network egress blocks external TCP.
- [ ] Replace the `OTHER`-only building option with Sai University's confirmed official directory.
- [ ] Transfer the report draft into the official university report format, which was not present in the repository.
