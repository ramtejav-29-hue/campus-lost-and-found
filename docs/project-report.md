# CampusConnect — project report draft

> This is a content draft, not the official Sai University report template. The official report format was not present in the project workspace and has not been fabricated here. Transfer these sections into the university-supplied format before submission.

## Abstract

CampusConnect is a web-based lost-and-found portal designed to help members of the Sai University community publish reports, search for possible matches, and privately verify ownership through a claim workflow. The project uses a responsive HTML/CSS/JavaScript client, an Express API, and MongoDB through Mongoose. Authentication uses bcrypt password hashes, signed short-lived JWT cookies, token-version revocation, and CSRF protection. Listing and claim workflows enforce server-side ownership, role, and state-transition rules.

## Problem statement

Lost-item information is often scattered across informal channels. People may not know where to report an item, how to locate a possible match, or how to verify ownership without exposing personal identifiers publicly. CampusConnect provides a shared searchable portal and keeps claim messages private to the claimant, listing owner, and administrators.

## Objectives

- Provide public search for open lost-and-found reports.
- Let registered students create, edit, and remove their own listings.
- Support private claims and controlled owner/admin review.
- Restrict administrative actions and statistics to authorized administrators.
- Protect credentials and uploaded files, validate data, and document repeatable testing and deployment.

## Scope and implementation

The implementation includes public search and detail pages, registration and login, profile access, personal and administrative dashboards, report CRUD, image uploads, claims, review/withdrawal, pagination, aggregate statistics, development seed tooling, and a Postman API collection. The data model uses User, Listing, and Claim collections with Mongoose validation and indexes. Listings are soft-removed; approved claims resolve their listing.

## Security and privacy controls

Passwords are stored as bcrypt hashes. JWT access cookies are HttpOnly, short-lived, and revocable through a token version. State-changing authenticated requests require a signed CSRF token and allowed origin. Public registration cannot select an account role. Public listing responses omit reporter identity, while claim details are restricted to the claimant, listing owner, and administrators. Uploads have a size limit, MIME allowlist, signature check, and generated storage names. Errors use a centralized response format and do not expose internal stack traces or database error messages to clients.

## Verification

Final local verification was performed on 2026-11-27. `npm.cmd test` passed all 14 automated tests (0 failures). The suite exercises authentication, role and ownership checks, listing search and lifecycle, image signature validation, claim privacy and workflow transitions, concurrent claim approval, dashboards, and seed idempotency.

The development-only in-memory MongoDB mode started successfully on 2026-11-27; GET /api/v1/health returned HTTP 200 with database: connected, and public listing retrieval reported 10 sample records. This database is temporary and is not presented as production persistence. Prior Atlas connection attempts loaded the project `.env` but failed to connect. Atlas SRV DNS returned three hosts; outbound TCP to port 27017 failed for all three. The backend emitted only a sanitized failure. Therefore live Atlas persistence remains unverified from this network.

The Postman collection contains 20 requests, parses as valid JSON, has valid raw JSON request bodies, and its event scripts compile. Its non-admin authorization case expects HTTP 403 after logging in as a student. A Postman/Newman CLI was not available, so the collection was not executed by a Postman runner; API behaviors are covered by the automated integration suite. Docker configuration was reviewed, but a container build could not be run because Docker is not installed in this environment.

Deployment preparation added a Render Blueprint as an optional paid hosting configuration using the existing persistent MongoDB Atlas database, generated production JWT/CSRF secrets, health checks, same-origin configuration, and a persistent upload disk. The Blueprint was not provisioned because no provider authentication was available. Its current paid configuration is USD $7/month for the small web instance plus USD $0.25/month for a 1 GB disk, before taxes or bandwidth. Atlas access from a hosted service still requires adding that service's outbound ranges to the Atlas allowlist. GitHub CLI authentication, provider credentials, and a Git remote were not available, so no publication or deployment occurred.

A later review compared free options. Oracle Cloud Always Free is the no-subscription candidate that can preserve the current local image uploads on VM storage while using Atlas for database persistence, but it is self-managed and idle instances may be reclaimed. Render Free has ephemeral filesystems, and Railway Free has a small volume and constrained monthly resource credit. No host was provisioned. Atlas plan/billing status, Oracle account eligibility, and a trusted production hostname remain unverified.

## Limitations and work requiring university input

- The official Sai University campus-building directory has not been supplied. The application therefore uses only the `OTHER` option and allows the configured directory to be added later; no official building names were invented.
- The official report template was not in the repository. This draft must be transferred into that template.
- Production deployment, production Atlas access, backup/retention, durable image storage, and institutional privacy review remain release prerequisites.

## Conclusion

CampusConnect implements the core lost-and-found reporting, discovery, and claim-review workflows with role-based controls and local automated verification. The remaining release checks are confirmation of official campus terminology, validation on a network that can reach Atlas, and deployment through the university-approved hosting and report processes.

## AI-use disclosure

AI assistance was used to inspect the codebase, draft and implement portions of the application and documentation, and help design/run tests. The project owner should review, understand, and verify all generated code and report claims, follow Sai University's disclosure rules, and amend this statement to match the actual use and required format before submission. No claim is made here about institutional approval of AI-generated work.
