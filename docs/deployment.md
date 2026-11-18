# Deployment preparation

This repository is prepared for a container or Node.js deployment, but it has not been published or deployed.

## Hosting choice and cost boundary

The free-hosting comparison in `docs/free-hosting-comparison.md` recommends OCI Always Free for a no-subscription demonstration because its VM can run this app against Atlas and preserve the current local image uploads on its persistent boot/block volume. This option requires account verification, Linux administration, a trusted HTTPS hostname, and has no availability guarantee; idle instances may be reclaimed. No OCI account or resource has been created.

The repository also includes `render.yaml` as an optional paid Render configuration. **Do not apply it without explicit payment approval.** Render was selected as the managed paid alternative because its native Node runtime supports this Express app, health checks, secret environment variables, and a durable disk for uploaded images. The Blueprint currently targets Singapore; confirm the Atlas cluster region before applying it.

The Blueprint uses the existing MongoDB Atlas database as the persistent database. It does not create a replacement or temporary database. It prompts for `MONGODB_URI`, generates separate JWT and CSRF secrets, derives the allowed same-origin browser origin from Render's assigned service URL, and mounts a 1 GB persistent disk for `/uploads`. Database credentials must be entered through Render's secret prompt, never committed. Before the service can connect, add only the deployed service's outbound IP ranges (visible in its Render Connect → Outbound panel) to Atlas Network Access. Never allowlist `0.0.0.0/0`.

The configured paid Render plan is 0.5 CPU / 512 MB, currently listed at USD $7/month; the 1 GB disk is currently listed at USD $0.25/GB/month. Fees, taxes, and bandwidth can vary. Applying the Blueprint may incur charges. No Render account was authenticated in the project environment, so the Blueprint has not been applied and no service URL or production test is claimed.

The local project environment has no `gh`, Render CLI, Railway CLI, Docker CLI, provider auth token, or Git remote. GitHub publication and provider provisioning therefore require account authorization. See `docs/submission-checklist.md` for remaining tasks and university-provided information.

## Required deployment settings

Configure these through the hosting platform's secret/configuration store:

| Variable | Deployment value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | The port assigned by the host; leave unset if the host injects it. |
| `MONGODB_URI` | The private connection URI for the production Atlas database. |
| `JWT_SECRET` | A generated random secret, at least 32 characters. |
| `CSRF_SECRET` | A separately generated random secret, at least 32 characters. |
| `CLIENT_ORIGINS` | Exact HTTPS origin(s) serving the frontend; never `*`. |
| `UPLOAD_DIR` | A durable volume path if local image uploads are enabled. |
| `MAX_UPLOAD_SIZE_MB` | `5` or a lower supported limit. |
| `CAMPUS_BUILDINGS` | Approved `CODE=Official Name` values; retain `OTHER`. |

Do not put real secrets in this repository, in a container image, in a Postman collection, or in build logs. Public registration assigns only the student role. Promote an already registered administrator with the controlled CLI from a trusted environment; do not add a public admin-registration path.

## Container

Build and run locally with Docker:

```powershell
docker build -t campusconnect:local .
docker run --name campusconnect --env-file .env -p 3000:3000 -v campusconnect-uploads:/app/uploads campusconnect:local
```

The named volume keeps uploaded images across container restarts. The app health route returns HTTP 200 only when Mongoose is connected; configure the host health check to use `/api/v1/health`. Run one app instance per container and let the platform manage its port and restart policy.

For offline development, `npm.cmd run dev:memory` starts the API with a temporary in-memory MongoDB database and fictional sample listings. This mode is development-only and discards all data at shutdown; it is not a persistence or production substitute.

## MongoDB Atlas network access

The deployment host must be able to resolve Atlas SRV records and open outbound TCP connections to the Atlas hosts on port 27017. Add only the deployment host's documented outbound address range or use private networking where available. An allowlisted development laptop IP does not grant the production host access. Never solve this by opening Atlas to `0.0.0.0/0`.

The local execution environment used during project work could not reach external TCP services (including HTTPS), so an Atlas connection from that environment was not verified. The app and database workflows were verified with the local in-memory MongoDB integration setup. Verify the production database from the actual deployment host before enabling the service.

## Launch checklist

- Set all environment variables through the host's private configuration controls.
- Confirm the exact frontend origin and update `CLIENT_ORIGINS`.
- Confirm Atlas permits the deployment host's egress and the production database user has only required database privileges.
- Attach durable image storage before accepting uploads; ephemeral container filesystems lose uploads on restart.
- Confirm `/api/v1/health` returns HTTP 200 and `database: connected` from the host.
- Create and verify the first admin through the trusted promotion command.
- Do not run the sample seeder against production.
- Review backups, retention, monitoring, TLS, and university privacy requirements before release.
