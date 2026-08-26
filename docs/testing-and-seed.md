# Testing and Seed Data

## Automated Tests

Run:

```bash
npm run test:e2e
```

When `DATABASE_URL_TEST` is set, e2e tests use that database instead of the development database. The test command applies Prisma migrations to the test database before running Jest. PostgreSQL and Redis must be running because the suite checks both database concurrency and the BullMQ worker path.

Start local test infrastructure:

```bash
docker compose up -d postgres redis
```

The suite cleans `Notification` rows and BullMQ queue state between tests.

Covered scenarios:

- root endpoint metadata
- paginated notification listing
- invalid pagination query
- valid create request
- idempotent create with the same payload
- conflict on the same idempotency key with a different payload
- successful processing through `processing` into `sent`
- provider failure with retry limit of three attempts
- concurrent processing causes only one provider call
- processing before `scheduledAt` returns conflict
- BullMQ enqueue endpoint and processor path
- stale `processing` recovery
- cancel idempotency
- cancelling sent notification conflict
- unknown notification returns `404`
- invalid create input returns `400`

## Seed Data

Seed data is for manual testing through Swagger or HTTP clients.

Create or reset the demo records:

```bash
npm run prisma:seed
```

Remove the demo records:

```bash
npm run prisma:seed:clear
```

Seeded scenarios:

- `seed-pending-due`: due `pending` notification, ready for `/process`
- `seed-pending-future`: future `pending` notification, `/process` returns `409`
- `seed-failed-retry`: failed notification with `attempts = 1`, retryable
- `seed-failed-attempt-2`: failed notification with `attempts = 2`, one attempt left
- `seed-stale-processing`: stale `processing` notification, ready for recovery
- `seed-sent`: already sent notification
- `seed-cancelled`: already cancelled notification
