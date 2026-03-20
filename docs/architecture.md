# StyleSync Architecture

## Goal

Use one backend for all clients:

- React: web only
- Flutter: Android, iOS, Linux, macOS, Windows

## High-Level Design

1. Client uploads `personImage` and `clothImage`.
2. API validates files, stores files and enqueues a DB-backed job.
3. Worker claims queued jobs and calls Python inference service asynchronously.
4. API exposes status/result endpoints.
5. Client polls status or uses websocket updates.

## Components

- `code/backend`: Node.js API, auth, upload, job orchestration
- `code/backend/inference-python`: Python inference microservice
- `packages/api-contract`: shared OpenAPI definition
- `code/frontend/react`: web frontend
- `code/frontend/flutter`: non-web frontend (mobile + desktop)

## Notes

- Keep image inference outside the main API process.
- Use PostgreSQL for job persistence on local machine and production.
- Use local filesystem storage for uploads/results in local development.
- Use object storage (S3/Azure Blob) in production.
- Use queue + worker for reliability and retries.
- Protect APIs with service auth and per-client ownership boundaries.
