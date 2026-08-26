# Operations

## Environment

```env
# Application
PORT=3000
API_PORT=3000
NODE_ENV=development

# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/email_service?schema=public"
DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/email_service_test?schema=public"
POSTGRES_HOST_PORT=5432

# Redis / BullMQ
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_HOST_PORT=6379
BULLMQ_PREFIX=bull

# Logging
LOG_LEVEL=info

# Prisma CLI
PRISMA_HIDE_UPDATE_MESSAGE=true
```

`DATABASE_URL`, `PORT`, `LOG_LEVEL`, and `REDIS_PORT` are validated by the application at startup. `REDIS_HOST` defaults to `localhost` when it is not set. `BULLMQ_PREFIX` namespaces Redis queue keys; e2e tests override it with `bull:test` so a running dev worker cannot consume test jobs. `DATABASE_URL_TEST` is used by the e2e test setup. `API_PORT`, `POSTGRES_HOST_PORT`, and `REDIS_HOST_PORT` are Docker Compose host-port settings. `PRISMA_HIDE_UPDATE_MESSAGE` keeps Prisma CLI output focused during local runs and CI.

## Local Services

Run PostgreSQL and Redis:

```bash
docker compose up -d postgres redis
```

Apply migrations:

```bash
npm run prisma:deploy
```

Create a development migration:

```bash
npm run prisma:migrate
```

Validate Prisma schema:

```bash
npx prisma validate
```

## Docker

Build the API image:

```bash
docker build -t email-service-api:test .
```

Run API, PostgreSQL, and Redis:

```bash
docker compose up --build
```

The API container runs `npm run prisma:deploy` before starting the compiled application. The image keeps Prisma CLI available for that startup migration step.

## CI

GitHub Actions workflow:

```text
.github/workflows/ci.yml
```

The workflow runs:

- `npm ci`
- `npm run prisma:generate`
- `npm run build`
- `npm run lint`
- `npm run test:e2e`

The CI job starts PostgreSQL and Redis services and uses `DATABASE_URL_TEST` for e2e tests.

Docker Compose uses these port variables:

```env
PORT=3000
API_PORT=3000
POSTGRES_HOST_PORT=5432
REDIS_HOST_PORT=6379
```

`PORT` is the port inside the API container. `API_PORT`, `POSTGRES_HOST_PORT`, and `REDIS_HOST_PORT` are ports exposed on the host machine.
