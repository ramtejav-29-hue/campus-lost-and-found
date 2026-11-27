# CampusConnect Submission Checklist

Status checked 2026-11-27 against the requirements recorded in `docs/requirements.md`.

## Completed locally

- [x] Core authentication, listing, claim, dashboard, admin, and campus-building configuration features are implemented.
- [x] Automated suite: `npm test` — 14 passed, 0 failed.
- [x] Local development smoke: in-memory development server started; health returned HTTP 200 with MongoDB connected; sample listings endpoint responded. The temporary server was stopped after the check.
- [x] Postman collection has 20 valid JSON requests. Admin access test correctly expects 403 for an authenticated non-admin.
- [x] `.env` is ignored and not tracked; upload directories are ignored and no upload files are tracked.
- [x] Dockerfile and ignore configuration are present and reviewed. A Docker build was not run because Docker is unavailable in the verification environment.
- [x] Render deployment Blueprint prepared at the repository root. It uses MongoDB Atlas, generated separate JWT/CSRF secrets, an HTTP health check, and a persistent upload disk. The Blueprint has not been applied.
- [x] Project report draft includes implementation, security, test outcomes, limitations, and AI-use disclosure.
- [x] Existing project and deployment-preparation commits are retained in the local repository.
- [x] Compared current free and paid hosting choices in `docs/free-hosting-comparison.md`; no cloud account or resource has been created.
- [x] Publishing audit (2026-11-27): prior project commits are retained; no remote; no `.env`, private uploads, credential-bearing MongoDB URI, or private-key block in the commit history. `.env.example` contains placeholders for secrets.
- [x] Confirmed local publishing credentials are unavailable: no GitHub CLI, stored Git Credential Manager login, or Git remote. A ChatGPT GitHub connection does not provide credentials to this local Git environment.

## External verification still pending

- [ ] Publish the repository to GitHub. No GitHub CLI, authenticated GitHub token, or Git remote is available in this environment.
- [ ] Choose and authorize a hosting account. The no-subscription candidate is OCI Always Free; it requires card-based identity verification and self-managed VM operations. The paid Render alternative requires explicit payment approval before applying `render.yaml`.
- [ ] For OCI, confirm home-region capacity, provision only Always Free resources, configure a trusted HTTPS hostname, open only required inbound ports, and set Atlas allowlist to the VM's actual egress IP.
- [ ] For Render, create the service from `render.yaml` only after explicit payment approval; then add its outbound IP ranges to Atlas.
- [ ] Supply `MONGODB_URI` in Render's secret prompt. Never commit or paste it into source files.
- [ ] Add the Render service's outbound IP ranges to MongoDB Atlas Network Access. Obtain them from the deployed Render service's Connect → Outbound panel and allowlist only those ranges. Do not use `0.0.0.0/0`.
- [ ] Verify production health and MongoDB connection after deployment, then test registration, login, listing creation/search, and claims against the hosted service.
- [ ] Verify actual image persistence after a service restart using the configured Render disk.
- [ ] Run the collection with Postman/Newman; neither CLI is installed here.
- [ ] Complete a cross-browser visual review; this environment did not provide a browser review session.

## University information required

- [ ] Official Sai University report template, plus required cover-page particulars (student name/ID, supervisor, department, academic year, signatures, and page/format rules if applicable).
- [ ] Official Sai University campus-building names/codes and an authoritative source. The app intentionally keeps only `OTHER` enabled until the list is confirmed.
- [ ] Any institution-specific privacy, data-retention, hosting, or AI-disclosure rules not included in the available requirements file.

## Cost and data handling

The Render Blueprint selects the paid 0.5 CPU / 512 MB web plan (currently listed at USD $7/month) and a 1 GB persistent disk (currently listed at USD $0.25/GB/month). Provider pricing, taxes, bandwidth, and account terms may change. Applying the Blueprint can incur charges. MongoDB Atlas remains the persistent application database; the Render disk stores uploaded images only.
