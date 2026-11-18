# CampusConnect

CampusConnect is a responsive lost-and-found portal for Sai University. Visitors can browse open reports; registered students can create and manage reports, submit claims, and review claims on their found-item reports; administrators can moderate records and view aggregate statistics.

## Stack

- HTML, CSS, and vanilla JavaScript
- Node.js 20+, Express 5, and Mongoose
- MongoDB Atlas or a local MongoDB server
- HttpOnly JWT session cookies, signed CSRF tokens, bcrypt password hashes

## Local setup

1. Install Node.js 20 or later and npm.
2. Copy `.env.example` to `.env` and fill in the MongoDB URI, JWT secret, and CSRF secret. Use separate random secrets of at least 32 characters. Keep `.env` private; it is ignored by Git.
3. Use an Atlas development database or a local MongoDB instance. The sample seeder refuses remote databases unless `ALLOW_REMOTE_SEED=true` is set explicitly.
4. Install and start the app:

   ```powershell
   npm.cmd ci
   npm.cmd start
   ```

   The API and frontend are served together. Open `http://127.0.0.1:3000/`; check `http://127.0.0.1:3000/api/v1/health` for database readiness.

5. To use the frontend through VS Code Live Server on port 5500, include its exact origin in `CLIENT_ORIGINS`. The example includes both `http://127.0.0.1:5500` and `http://localhost:5500`.

The default building selector provides only `OTHER` because the university's official campus directory has not been supplied. When approved, set `CAMPUS_BUILDINGS` to a comma-separated list of `CODE=Official Name` entries, keeping `OTHER` available. The API publishes configured options at `/api/v1/config/campus-buildings`.

If Atlas or another external MongoDB service is unreachable, run `npm.cmd run dev:memory`. This starts the same API with 12 fictional sample listings in a temporary in-memory MongoDB database; all records disappear when the process stops. It is for development only and refuses `NODE_ENV=production`.

## Features

- Public listing search with keyword, type, category, location, building, and pagination filters.
- Student registration, login, logout, safe profile updates, and protected dashboards.
- Lost/found reports with size-limited JPEG, PNG, or WebP uploads, owner edits, status transitions, and soft removal.
- Private claims on open found reports; claimants can withdraw pending claims, while listing owners/admins can approve or reject them.
- Approval resolves the listing and prevents a second approved claim.
- Admin dashboard, listing and claim management, statistics, and a controlled existing-account promotion command.
- Idempotent development seed with 12 fictional, clearly marked sample listings and no real contact information.

## Development data and administrator setup

Run `npm.cmd run seed` only against a local development database. To allow a remote development database, set `ALLOW_REMOTE_SEED=true` for that command after confirming the target database. The seeder refuses `NODE_ENV=production` and does not run automatically.

Public registration always creates a student. To promote an existing registered account through the controlled CLI, set `ADMIN_EMAIL` in the local process environment and run `npm.cmd run admin:promote`. This command does not create a new account or change passwords.

## Tests and API collection

Run `npm.cmd test`. The integration suite uses `mongodb-memory-server`, so the automated tests do not connect to Atlas or use `.env` database credentials. Import `tests/postman/CampusConnect.postman_collection.json` into Postman for manual API checks. Store test account values in a private Postman environment, not in the collection file.

## Deployment preparation

See [deployment instructions](docs/deployment.md). The repository includes a Dockerfile and CI workflow. Deployment is not performed from this repository; production requires a managed secret store, exact allowed browser origins, Atlas network access for the host, and durable storage for uploaded images.

## Project documentation

- [Requirements](docs/requirements.md)
- [Data model](docs/data-model.md)
- [API design](docs/api-design.md)
- [Deployment](docs/deployment.md)
- [Project report draft](docs/project-report.md)

The report draft includes an AI-use disclosure and identifies the official university building list and report template as materials that must be supplied before they can be represented as confirmed.
