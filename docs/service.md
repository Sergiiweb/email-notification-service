# Service Design

## Modules

- `AppModule`: root module, configuration, logging, Prisma, BullMQ, health, notifications
- `HealthModule`: liveness endpoint, readiness endpoint, and repository-backed PostgreSQL and Redis connectivity checks
- `NotificationsModule`: notification API, business logic, repository, BullMQ queue, processor, and delivery provider binding
- `PrismaModule`: shared Prisma client lifecycle

Controllers expose HTTP contracts only. Services contain business rules and state transitions. Repositories are the only application-layer classes that call Prisma directly.

## Notification State Machine

Supported states:

```text
pending -> processing -> sent
                    -> failed
pending -> cancelled
failed  -> processing
failed  -> cancelled
```

The service enforces transitions in `NotificationsService`.

## Queue Processing

BullMQ is configured with Redis in `AppModule`.

Queue details:

- queue name: `notifications`
- job name: `process-notification`
- job data: `{ notificationId }`
- job ID: the notification ID
- Redis key prefix: `BULLMQ_PREFIX`, default `bull`

`POST /notifications/:id/enqueue` validates that the notification exists and adds a job. `NotificationProcessor` consumes the job and calls `NotificationsService.process(id)`. The manual process endpoint remains because the assignment explicitly models a worker invocation endpoint and it is useful for deterministic tests and Swagger checks.

## Idempotent Create

`idempotencyKey` is unique in PostgreSQL.

Create flow:

1. Normalize payload.
2. Compute `payloadHash`.
3. Insert notification.
4. On unique conflict, load existing notification by `idempotencyKey`.
5. Same hash returns the existing notification.
6. Different hash returns `409 Conflict`.

`payloadHash` is internal. It avoids storing the full create request only to detect whether a key was reused with different input.

## Processing Concurrency

Processing uses an atomic `updateMany` acquire step:

```ts
await notificationsRepository.acquireForProcessing({
  id,
  now,
  maxAttempts: 3,
});
```

The repository implements this with a conditional Prisma `updateMany`. Only the request that updates one row calls the provider. The provider call happens after the database acquire step, outside a long transaction.

## Stale Processing Recovery

`updatedAt` is maintained by Prisma and changes whenever a notification is updated.

Manual recovery uses:

```ts
await notificationsRepository.recoverStaleProcessing({
  staleBefore,
  lastError: "Recovered stale processing notification.",
});
```

The repository marks only `processing` notifications with `updatedAt < staleBefore` as `failed`. This handles the failure scenario where the process crashes after acquiring a notification but before writing `sent` or `failed`.

## Delivery Provider

The provider is injected through `DELIVERY_PROVIDER`.

`DeliveryProvider` is a TypeScript interface, so it does not exist at runtime. NestJS dependency injection needs a runtime token. `Symbol("DELIVERY_PROVIDER")` gives a unique token and avoids collisions with string tokens.

The fake provider:

- waits briefly to make concurrent behavior testable
- succeeds for normal email addresses
- throws for recipients ending with `@fail.test`

## Data Model

Important database constraints and indexes:

- primary key on `id`
- unique constraint on `idempotencyKey`
- index on `(status, scheduledAt)`
- index on `recipientEmail`

The Prisma schema uses the standard Prisma 6 datasource format:

```prisma
url = env("DATABASE_URL")
```

The project is pinned to Prisma 6. `npx prisma validate` confirms the schema is valid.
