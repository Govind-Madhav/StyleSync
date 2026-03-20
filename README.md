# StyleSync

StyleSync is a virtual try-on project with a split frontend strategy:

- React frontend (web only)
- Flutter frontend (Android, iOS, Linux, macOS, Windows)
- Node.js API backend
- Shared API contract for all clients

## Workspace Structure

```text
StyleSync/
	code/
		frontend/
			flutter/                                  # Flutter app (Android/iOS/Linux/macOS/Windows)
			react/                                    # React app (Web only)
		backend/                                      # Node.js backend
	packages/
		api-contract/                                 # Shared OpenAPI contract
	docs/
		architecture.md
```

## Why This Structure

- One backend serves all platforms using the same API contract.
- React owns the browser experience.
- Flutter owns native/mobile/desktop clients.
- Client-specific UI and device handling stay in each client app.
- Backend owns auth, uploads, job orchestration, status, and result delivery.
- Inference can be a separate service behind the API.

## Quick Start

### Flutter app (existing)

```bash
cd code/frontend/flutter
flutter pub get
flutter run
```

### React web app (new)

```bash
cd code/frontend/react
npm install
npm run dev
```

### Node API (new)

```bash
cd code/backend
npm install
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run dev
```

Start worker in a separate terminal:

```bash
cd code/backend
npm run dev:worker
```

### Python inference service (new)

```bash
cd code/backend/inference-python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
npm run dev:inference
```

Start both services for full backend flow:

1. Python inference service on port 8000
2. Node API on port 4000
3. Node worker process for queue consumption

Request headers required by backend endpoints:

- Authorization: Bearer <accessToken> from /auth/login

Auth routes available on backend:

- POST /auth/register
- POST /auth/login
- POST /auth/refresh
- POST /auth/logout
- POST /auth/forgot-password
- POST /auth/reset-password

Try-on job APIs now include:

- Cursor pagination and status filtering on GET /api/tryon/jobs
- Cancel endpoint: DELETE /api/tryon/jobs/{jobId} (for non-processing jobs)
- Automatic retry with capped attempts for transient inference failures

Local PostgreSQL expected by default:

- host: localhost
- port: 5432
- database: stylesync
- user: postgres
- password: postgres

If your local DB uses different credentials, update DATABASE_URL in code/backend/.env.

## API Contract

OpenAPI spec is located in `packages/api-contract/openapi.yaml`.
Both Flutter and React should consume the same endpoints.

## Current Status

- Static try-on flow in Flutter UI exists.
- Live try-on is still a placeholder.
- Frontend and backend are now grouped under `code/`.
- Backend now includes Node API + PostgreSQL + Python inference flow.
- Auth engine is integrated into backend API and uses PostgreSQL via Prisma (single schema source).
