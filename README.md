# Email Notification Service

NestJS test-assignment project that implements a REST API for scheduling, cancelling, and processing email notifications.

The project is intentionally small, but it includes production-style decisions around idempotency, database-backed concurrency, structured logging, health checks, Docker Compose, Swagger, tests, and a BullMQ processing path.

## Stack

- Node.js
- TypeScript
- NestJS
- PostgreSQL
- Redis / BullMQ
- Prisma
- Jest / Supertest
- Swagger
- Structured logging with Pino

## Local Run

```bash
cp .env.example .env
npm ci
docker compose up -d postgres redis
npm run prisma:deploy
npm run prisma:seed
npm run start:dev
```

With the example environment, the API listens on `PORT=3000`.

- API entrypoint: `GET /`
- Swagger UI: `GET /docs`
- Liveness check: `GET /health`
- Readiness check: `GET /ready`

On Windows PowerShell, copy the environment file with:

```powershell
Copy-Item .env.example .env
```

## Docker Run

```bash
docker compose up --build
```

The API container applies Prisma migrations before starting.

## Scripts

```bash
npm run build
npm run start
npm run start:dev
npm run test:e2e
npm run prisma:migrate
npm run prisma:deploy
npm run prisma:seed
npm run prisma:seed:clear
```

## Quick Manual Test

After `npm run prisma:seed`, open `GET /docs` and use the seeded IDs from `GET /notifications`.

Useful checks:

- `GET /health` returns liveness only.
- `GET /ready` checks PostgreSQL and Redis.
- `POST /notifications/{seed-pending-due-id}/enqueue` returns `202`, then `GET /notifications/{id}` should become `sent`.
- `POST /notifications/{seed-cancelled-id}/enqueue` returns `409`.
- `POST /notifications/{seed-failed-retry-id}/enqueue` retries a failed notification until the three-attempt limit.
- `POST /notifications/recover-stale-processing` recovers the seeded stale `processing` notification.

To create a fresh notification in Swagger, use any new `Idempotency-Key` header and a future `scheduledAt`. To process immediately, either use seeded due records or create directly in the database/seed with a past `scheduledAt`, because the public create endpoint intentionally accepts only future schedules.

## Documentation

- [API](docs/api.md)
- [Service Design](docs/service.md)
- [Logging](docs/logging.md)
- [Testing and Seed Data](docs/testing-and-seed.md)
- [Operations](docs/operations.md)

## Trade-offs / Failure Scenarios / Next Steps

- There is no background scheduler. Processing can be triggered manually through `POST /notifications/:id/process` or queued through `POST /notifications/:id/enqueue`.
- The BullMQ endpoint enqueues a `process-notification` job and the worker reuses the same processing use-case as the manual endpoint.
- Recovery for stale `processing` rows is also manual through `POST /notifications/recover-stale-processing`.
- Provider calls are not made inside long database transactions. The database is used only to atomically acquire processing rights.
- There is no outbox or exactly-once delivery guarantee. The implementation prevents concurrent provider calls for the same notification inside this API, but real external delivery still needs provider-side idempotency.
- E2E tests use `DATABASE_URL_TEST` when it is configured, require PostgreSQL and Redis, and clean the notification table and BullMQ queue between cases.
