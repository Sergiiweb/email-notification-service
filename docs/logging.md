# Logging

The app uses `nestjs-pino`.

## Runtime Modes

Development:

- formatted with `pino-pretty`
- colorized
- single-line output
- compact request and response fields

Production and test:

- structured JSON logs
- test logging is silenced

## Configuration

Environment variable:

```env
LOG_LEVEL=info
```

Supported values:

- `debug`
- `info`
- `warn`
- `error`
- `silent`

## Request Logging

Request logs keep only operationally useful fields:

```json
{
  "req": {
    "id": 1,
    "method": "GET",
    "url": "/notifications"
  },
  "res": {
    "statusCode": 200
  },
  "responseTime": 4
}
```

`authorization` and `cookie` headers are redacted.

Automatic request logs ignore:

- `/favicon.ico`
- `/service-worker.js`

## Logging Helpers

Logging helpers live in `src/common/logging/logger-level.ts`:

```ts
logDebug(logger, "Message", { fields: { notificationId } });
logInfo(logger, "Message", { fields: { notificationId } });
logWarn(logger, "Message", { fields: { notificationId }, error });
logError(logger, "Message", { fields: { notificationId }, error });
```

Errors are normalized through `toLogError` and long strings are truncated.
