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

The automated suite uses `mongodb-memory-server` and does not depend on Atlas. At the time of this draft, coverage includes authentication, listing search and ownership, file signature validation, claim privacy and state rules, concurrent approval, dashboards/statistics, admin authorization, and seed idempotency. Record the final test command, date, count, and results after the final project review.

Atlas SRV records were resolvable during project diagnostics, but outbound TCP connections to the three resolved hosts on port 27017 failed in the execution environment; outbound HTTPS checks also failed. Therefore a live Atlas connection has not been verified from this environment. A local in-memory database was used to verify backend startup and a healthy HTTP response. This is not evidence of production Atlas connectivity.

## Limitations and work requiring university input

- The official Sai University campus-building directory has not been supplied. The application therefore uses only the `OTHER` option and allows the configured directory to be added later; no official building names were invented.
- The official report template was not in the repository. This draft must be transferred into that template.
- Production deployment, production Atlas access, backup/retention, durable image storage, and institutional privacy review remain release prerequisites.

## Conclusion

CampusConnect implements the core lost-and-found reporting, discovery, and claim-review workflows with role-based controls and local automated verification. The remaining release checks are confirmation of official campus terminology, validation on a network that can reach Atlas, and deployment through the university-approved hosting and report processes.

## AI-use disclosure

AI assistance was used to inspect the codebase, draft and implement portions of the application and documentation, and help design/run tests. The project owner should review, understand, and verify all generated code and report claims, follow Sai University's disclosure rules, and amend this statement to match the actual use and required format before submission. No claim is made here about institutional approval of AI-generated work.
