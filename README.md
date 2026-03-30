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

## Start Everything (Windows)

Use this section when you want the full local stack running: backend API, inference service, and frontend.

### 1. Prerequisites

- Node.js 18+
- npm 9+
- Python 3.10+
- PostgreSQL running locally
- Flutter SDK (for Flutter app)

### 2. First-Time Setup

From project root:

```powershell
cd "E:\My projects\StyleSync"
npm install
```

Backend setup:

```powershell
cd code\backend
npm install
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate -- --name init
```

Set required values in `code/backend/.env`:

- `DATABASE_URL` (local PostgreSQL connection)
- `REPLICATE_API_TOKEN` (required for static try-on inference)
- `REPLICATE_MODEL` or `REPLICATE_VERSION` (choose one)
- SMTP fields if you want OTP over email:
	- `SMTP_HOST`
	- `SMTP_PORT`
	- `SMTP_SECURE`
	- `SMTP_USER`
	- `SMTP_PASS`
	- `SMTP_FROM`

Python inference setup:

```powershell
cd ..\inference-python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

React setup:

```powershell
cd ..\..\frontend\react
npm install
```

Flutter setup:

```powershell
cd ..\flutter
flutter pub get
```

### 3. Fastest Way To Run Everything

From project root:

```powershell
cd "E:\My projects\StyleSync"
npm run dev:all
```

What this starts:

1. Node API on `http://localhost:4000`
2. Python inference service on `http://localhost:8000`
3. Flutter Windows app

If ports are already in use, run:

```powershell
npm run dev:all:reset
```

### 4. Run Web Instead Of Flutter

From project root:

```powershell
cd "E:\My projects\StyleSync"
npm run dev:web
```

This starts:

1. Node API on `http://localhost:4000`
2. Python inference service on `http://localhost:8000`
3. React web app (Vite) on `http://localhost:5173`

### 5. Manual Start (3 Terminals)

If you prefer running each service manually:

Terminal 1 (API):

```powershell
cd "E:\My projects\StyleSync\code\backend"
npm run dev
```

Terminal 2 (Inference):

```powershell
cd "E:\My projects\StyleSync\code\backend"
npm run dev:inference
```

Terminal 3:

- React:

```powershell
cd "E:\My projects\StyleSync\code\frontend\react"
npm run dev
```

- Or Flutter:

```powershell
cd "E:\My projects\StyleSync\code\frontend\flutter"
flutter run -d windows
```

### 6. Health Checks

- API health: `GET http://localhost:4000/health`
- Inference health: `GET http://localhost:8000/health`

If login/register fails from app, first confirm backend API is up on port 4000.

### 7. Stop Services

- If started with `dev:all` or `dev:web`, press `Ctrl + C` once in that terminal.
- To force clear API/inference ports:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/kill-dev-ports.ps1
```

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
