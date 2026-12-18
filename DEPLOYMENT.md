# Deployment (prepared, never run)
Images: `Dockerfile` (API and worker) and `web/Dockerfile`; `docker-compose.yml` wires Postgres, Redis, API, worker and web. Run `docker compose up --build`.
For local Compose, put the comma-separated admin account emails in `.env` as `ADMIN_EMAILS=you@example.com` before starting; no account is an administrator by default. Any host needs: Postgres, a Redis with `maxmemory-policy noeviction` and AOF, one API process, one or more always-on worker processes, the web app with `API_URL` pointing at the API, `COOKIE_SECURE=true` behind HTTPS, and `ADMIN_EMAILS`. Run `npm run migrate` on release.
Check hosting costs first: workers must stay running, and some hosted Redis plans bill per command, which BullMQ polling uses. Nothing has been deployed.
