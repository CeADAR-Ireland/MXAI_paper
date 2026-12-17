# MXAI

MXAI is a multimodal explainable AI (XAI) platform. This repository is the **Core** edition: a web
application that runs **SHAP** and **LIME** explanations on tabular models, deployed with Docker Compose.

## Quick start (about 5 minutes)

**Requirements:** Docker Engine 20.10.17+ and Docker Compose v2 (`docker compose version`), about 20 GB
free disk, 8 GB RAM for Docker, and internet access for the first build.

```bash
cp .env.example .env                              # works as-is for a local run
cp backend/.env.example backend/.env.production   # backend settings, works as-is
docker compose up -d --build                      # first build takes a few minutes
docker compose ps                                 # wait until backend, frontend and xai-services are "healthy"
```

Open **http://localhost:5173** and sign in with **`demo` / `demo`** (a test user created automatically; see
[Keycloak: pre-configured for testing](#keycloak-pre-configured-for-testing)).

Stop: `docker compose down`. Stop and delete all data: `docker compose down -v`.

## Services and URLs

| Service | URL | Notes |
| :-- | :-- | :-- |
| MXAI frontend | http://localhost:5173 | sign in: `demo` / `demo` |
| Keycloak admin console | http://localhost:8080 | user `admin`, password `KEYCLOAK_ADMIN_PASSWORD` (`admin` by default), realm `xai-realm` |
| Backend API | http://localhost:4001 | health: `/health/ready` |
| XAI service | http://localhost:5001 | health: `/health`, methods: `/api/xai/methods` |
| MinIO Console | http://localhost:9203 | login: `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` |
| MinIO API (presigned URLs) | http://localhost:9202 | used by the browser for uploads and downloads |

| Component | Technology | Role |
| :-- | :-- | :-- |
| `frontend` | React/TypeScript, nginx | Web UI |
| `backend` | Node.js/Express | API: explanation records, uploads, job status |
| `xai-services` | Python/Flask | Runs the SHAP and LIME explanations |
| `mongodb` | MongoDB 7 | Explanation records and job status |
| `minio`, `minio-setup` | MinIO | Object storage; the one-shot job creates the buckets |
| `keycloak` | Keycloak | Bundled identity provider. On first start it imports realm `xai-realm`, the clients `mxai-client` and `xai-backend`, and the `demo` user from `dev-keycloak-realm.json` |

## Keycloak: pre-configured for testing

The stack includes a Keycloak identity provider that configures itself on first start from
`dev-keycloak-realm.json`. **You do not need to create a realm, a client or a user** to try MXAI. The import creates:

| Item | Value |
| :-- | :-- |
| Realm | `xai-realm` |
| Frontend client | `mxai-client` (public client, PKCE `S256`, redirect URI `http://localhost:5173/*`) |
| Backend client | `xai-backend` (client secret `change-me-dev-secret`, matching `KEYCLOAK_CLIENT_SECRET` in `.env`) |
| **Test user** (sign in to MXAI) | username **`demo`**, password **`demo`** |
| **Keycloak admin console** | http://localhost:8080, username **`admin`**, password **`admin`** (value of `KEYCLOAK_ADMIN_PASSWORD` in `.env`) |

To add more users: open the admin console, select realm `xai-realm`, then **Users → Create new user**, and under
**Credentials** set a password with **Temporary** turned off.

The realm is imported only the first time Keycloak starts. If you edit `dev-keycloak-realm.json` and want it
applied again, reset Keycloak's data:
`docker compose down && docker volume rm mxai_keycloak_data && docker compose up -d`.

These credentials are for local testing only. For a real deployment, a production
Keycloak (see below) is needed, and never keep the demo user or the fixed client secret.

## Configuration

All configuration is in the root `.env` (copy of `.env.example`). Required variables stop `docker compose`
with an explicit error if they are missing.

| Variable | Meaning |
| :-- | :-- |
| `MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD` | MongoDB root account. Use URL-safe characters |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | MinIO root account (also used by the backend and `xai-services`) |
| `SESSION_SECRET` | Random value, e.g. `openssl rand -hex 32` |
| `FRONTEND_URL` | Browser origin(s) allowed by CORS, comma-separated |
| `MINIO_PUBLIC_ENDPOINT` | URL the **browser** uses to reach MinIO |
| `KEYCLOAK_ISSUER` | Issuer URL of the realm, `https://<host>/realms/<realm>` |
| `KEYCLOAK_JWKS_URI` | Internal URL the backend uses to fetch signing keys (bundled Keycloak). Leave empty if `KEYCLOAK_ISSUER` is reachable from the backend container |
| `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | Backend client (`xai-backend`) |
| `KEYCLOAK_ADMIN_PASSWORD` | Admin password of the bundled Keycloak |
| `VITE_API_URL`, `VITE_KEYCLOAK_URL`, `VITE_KEYCLOAK_REALM`, `VITE_KEYCLOAK_CLIENT_ID` | Frontend settings, **compiled into the build** |
| `VITE_BASE_PATH` | Path the frontend is served under, `/` by default (compiled into the build) |
| `MINIO_UI_BASE_URL`, `BACKEND_PUBLIC_URL` | Optional: links shown in the UI / used in callbacks |

**Build time vs. runtime.** `VITE_*` values are compiled into the frontend. After changing one:
`docker compose build frontend && docker compose up -d frontend`. Other values are read when a container starts:
`docker compose up -d --force-recreate backend`.

Backend-only settings are in `backend/.env.production`, created from `backend/.env.example` in the quick start.
A value set in `docker-compose.yml` wins over the same key in that file, so edit the root `.env` for the database,
storage and Keycloak settings.

## Health checks

```bash
docker compose ps
curl --fail http://127.0.0.1:4001/health/ready   # checks MongoDB is reachable
curl --fail http://127.0.0.1:5001/health
```

## Try an explanation

If you want to test the app without your own model, sample files are included:

1. In the app, open **Sample Models** (left menu) and download the sample tabular model and its dataset. The same
   files are in the repository under `frontend/assets/`.
2. Click **New Explanation**.
3. **Model bundle:** upload the sample model. **Input data:** upload the sample dataset.
4. **Explanation:** choose **SHAP** and/or **LIME**, then **Create Explanation**.
5. The explanation appears in the **Explanations** list. Its status goes from pending to explained (usually under a
   minute); open it to see the plots and feature importances.

> `.env.example` ships local-evaluation values (demo user, dev passwords).

## Tests

```bash
make test                      # backend unit tests + frontend tests
cd xai-services && pip install -r requirements.txt -r requirements-test.txt && pytest -q
```

Backend integration tests need throwaway MongoDB and MinIO (`docker-compose.test.yml`, `backend/.env.test`).
Never point them at a running deployment.

## Troubleshooting

- **Everything returns 401 after resetting Keycloak or changing settings.** Your browser holds an old token. Sign
  out, or clear site data for `localhost:5173` and `localhost:8080`, and sign in again.
- **`env file .../backend/.env.production not found`.** Run `cp backend/.env.example backend/.env.production`.
- **Keycloak realm or `demo` user is missing.** The realm is imported only on first start. Reset it with
  `docker compose down && docker volume rm mxai_keycloak_data && docker compose up -d`.
- **Sign-in redirect fails or loops.** The Keycloak client's redirect URIs must match the frontend URL exactly, and
  the `VITE_KEYCLOAK_*` values must be correct when the frontend was *built*. Rebuild after changing them.
- **Backend rejects tokens.** `KEYCLOAK_ISSUER` must equal the `iss` claim of the token (the URL the browser uses),
  and the backend must be able to fetch signing keys from `KEYCLOAK_JWKS_URI` (or the issuer if it is empty).
- **Browser requests blocked by CORS.** `FRONTEND_URL` must equal the browser origin.
- **Uploads or downloads fail.** `MINIO_PUBLIC_ENDPOINT` must be reachable from the browser, and the MinIO
  credentials must match on `minio`, `backend` and `xai-services`.
- **Blank page behind a proxy.** `VITE_BASE_PATH` must match the proxy path.
- **A container name or port is already in use.** Remove old containers (`docker ps -a`) or stop whatever uses
  ports 5173, 4001, 5001, 8080, 9202, 9203 or 27018.
- **MinIO image will not pull.** MinIO's image distribution has moved before; set `MINIO_IMAGE` in `.env` to a
  current tag.

## License

MXAI is developed by CeADAR, Ireland's Centre for AI, at University College Dublin.

Copyright 2026 CeADAR, University College Dublin. Licensed under the Apache License, Version 2.0; see
[LICENSE](LICENSE) and [NOTICE](NOTICE).