# API

## Entrypoint

```http
GET /
```

Returns service metadata and links to useful endpoints.

## Liveness

```http
GET /health
```

Checks that the application process is alive.

## Readiness

```http
GET /ready
```

Checks PostgreSQL and Redis connectivity.

## List Notifications

```http
GET /notifications?page=1&limit=20
```

Returns notifications ordered by newest first.

Pagination:

- `page`: default `1`, minimum `1`
- `limit`: default `20`, minimum `1`, maximum `100`

Response:

```json
{
  "items": [],
  "meta": {
    "total": 0,
    "page": 1,
    "limit": 20,
    "totalPages": 0
  }
}
```

## Create Notification

```http
POST /notifications
Idempotency-Key: 6f9098ee-fc91-45f8-875e-446f2f12f50b
Content-Type: application/json

{
  "recipientEmail": "user@example.com",
  "subject": "Your weekly report",
  "scheduledAt": "2030-09-01T10:00:00.000Z"
}
```

Creates a `pending` notification with `attempts = 0`.

Validation:

- `Idempotency-Key` header is required
- `recipientEmail` must be a valid email
- `subject` is trimmed and must contain 1-120 characters
- `scheduledAt` must be a valid future date

Idempotency:

- same key and same normalized payload returns the existing notification
- first successful create returns `201 Created`
- idempotent replay with the same normalized payload returns `200 OK`
- same key and different normalized payload returns `409 Conflict`
- `idempotencyKey` is not returned in API responses

## Get Notification

```http
GET /notifications/:id
```

Returns `404 Not Found` for unknown IDs.

## Cancel Notification

```http
POST /notifications/:id/cancel
```

Transitions:

- `pending` -> `cancelled`
- `failed` -> `cancelled`
- `cancelled` -> `cancelled`

Conflicts:

- `processing` returns `409 Conflict`
- `sent` returns `409 Conflict`

Unknown ID returns `404 Not Found`.

## Process Notification

```http
POST /notifications/:id/process
```

This endpoint simulates a queue worker.

Allowed source statuses:

- `pending`
- `failed`

Rules:

- processing cannot start before `scheduledAt`
- maximum delivery attempts is `3`
- before calling the provider, the notification atomically moves to `processing` and `attempts` increments by one
- successful provider call moves the notification to `sent` and sets `deliveredAt`
- failed provider call moves the notification to `failed` and sets `lastError`

Concurrent process contract:

- only one concurrent request can acquire the notification and call the provider
- the losing request returns `409 Conflict`

## Enqueue Processing Job

```http
POST /notifications/:id/enqueue
```

Adds a BullMQ `process-notification` job for an existing notification and returns:

```json
{
  "jobId": "6f9098ee-fc91-45f8-875e-446f2f12f50b"
}
```

Contract:

- unknown notification ID returns `404 Not Found`
- notification that is already `cancelled`, `processing`, `sent`, scheduled for the future, or out of attempts returns `409 Conflict`
- successful enqueue returns `202 Accepted`
- the worker calls the same processing use-case as `POST /notifications/:id/process`
- if the notification is no longer processable when the worker runs, the job fails and the notification state is left unchanged by the failed acquire step

## Recover Stale Processing Notifications

```http
POST /notifications/recover-stale-processing
Content-Type: application/json

{
  "staleAfterSeconds": 300
}
```

Marks `processing` notifications as `failed` when their last update is older than the cutoff.

Rules:

- `staleAfterSeconds` is optional and defaults to `300`
- minimum value is `1`
- maximum value is `86400`
- fresh `processing` notifications are not changed
