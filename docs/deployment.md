# Render Free deployment preparation

CampusConnect is configured for a Render Free Node.js web service. This configuration has not been deployed. It uses the existing MongoDB Atlas database for persistent application records and Cloudinary for durable image uploads. Render Free's local filesystem is ephemeral, so production image uploads must never rely on local disk.

## Render service

The `render.yaml` Blueprint selects the `free` plan, installs production dependencies with `npm ci --omit=dev`, starts the server with `npm start`, and uses `/api/v1/health` as its health check. It does not request a persistent disk or provision a database. The frontend and API are served from the same Express service. The Blueprint derives the exact allowed browser origin from `RENDER_EXTERNAL_URL`.

To create the service, connect the GitHub repository in Render and select the `master` branch. If the repository is private, authorize Render's GitHub integration to read it. Review the Blueprint before applying. No paid resources should be selected.

Render Free instances may sleep and have ephemeral local storage. Cloudinary provides image persistence; MongoDB Atlas remains the persistent database. The local development storage mode is used only when `NODE_ENV` is `development` or `test`.

## Required environment variables

Set these in the Render service's environment settings. Never place real credentials in the repository, `render.yaml`, build commands, test fixtures, or logs.

| Variable | Required value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Supplied by Render automatically. |
| `MONGODB_URI` | Existing MongoDB Atlas connection URI for the production database. Enter as a secret. |
| `JWT_SECRET` | Unique generated random value, at least 32 characters. |
| `CSRF_SECRET` | A different generated random value, at least 32 characters. |
| `CLIENT_ORIGINS` | Exact HTTPS origin of the deployed Render service; the Blueprint uses `RENDER_EXTERNAL_URL`. Do not use `*`. |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary product environment name. |
| `CLOUDINARY_API_KEY` | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret; keep private. |
| `MAX_UPLOAD_SIZE_MB` | `5` or a lower supported value. |
| `UPLOAD_DIR` | Used only to serve any available legacy local uploads; new production uploads always use Cloudinary. |
| `CAMPUS_BUILDINGS` | Approved `CODE=Official Name` values, retaining `OTHER`; currently the official directory is pending. |

Cloudinary credentials are deliberately empty in `.env.example`. Outside `development` and `test`, the application fails configuration validation when any Cloudinary value is missing. It returns a sanitized storage error if an upload fails and never falls back to writing production uploads locally.

## Image storage behavior

The API retains its JPEG, PNG, and WebP signature/MIME checks and 5 MiB limit. In production it uploads through the official Cloudinary Node.js SDK using generated public IDs prefixed with `campusconnect-listing-`. The `Listing.image` record stores the provider, Cloudinary public ID, secure URL, MIME type, and byte size. The public API uses the stored HTTPS URL directly. Existing records without a provider or URL continue to use the legacy `/uploads/<storageKey>` path.

Replacing or removing an image from a listing attempts to delete only the previous Cloudinary asset associated with that listing and only when its public ID has the application's prefix. Listing soft-removal does not delete its image. Existing local image files are not automatically copied to Cloudinary. If such records exist in the production database, migrate their files and update their records before depending on those images from an ephemeral host.

## Atlas connectivity

The Render service must resolve the Atlas SRV records and connect to Atlas over outbound TCP port 27017. After the service is created, configure Atlas Network Access for the outbound IP addresses/ranges shown by the deployment provider, using the narrowest supported entries. Do not use `0.0.0.0/0`. Use a database user with only the privileges required by the application. The development laptop's IP allowlist entry does not grant access to Render.

The health route returns HTTP 200 only while Mongoose is connected and otherwise returns HTTP 503. Confirm both `status: "ok"` and `database: "connected"` from the deployed service; a build-success message alone does not verify database connectivity.

## Verification before accepting traffic

1. Confirm the service is on the Free plan and the deploy uses the intended `master` commit.
2. Confirm all environment variables above are set through the provider's private configuration controls.
3. Confirm the service can reach Atlas and `/api/v1/health` reports a connected database.
4. Upload a test image and verify its HTTPS Cloudinary URL is returned and still loads after a Render restart/redeploy.
5. Exercise registration, login, listing creation/search, and claim submission/review against the deployed service.
6. Verify secrets and private uploads are not in Git or build logs.

Do not run the development seed against production. Configure an administrator only through the controlled promotion command from a trusted environment. Review backup, privacy, retention, and institutional hosting requirements before release.
