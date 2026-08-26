const DEFAULT_MAX_LENGTH = 2_000;

export type LogError = {
  name: string;
  message: string;
  stack?: string;
  cause?: unknown;
};

export function toLogError(
  error: unknown,
  maxLength = DEFAULT_MAX_LENGTH,
): LogError {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: truncate(error.message, maxLength),
      stack: error.stack ? truncate(error.stack, maxLength) : undefined,
      cause: normalizeCause(error.cause, maxLength),
    };
  }

  return {
    name: "NonError",
    message: truncate(safeStringify(error), maxLength),
  };
}

export function toErrorMessage(
  error: unknown,
  maxLength = DEFAULT_MAX_LENGTH,
): string {
  if (error instanceof Error) {
    return truncate(error.message, maxLength);
  }

  return truncate(safeStringify(error), maxLength);
}

function normalizeCause(cause: unknown, maxLength: number): unknown {
  if (!cause) {
    return undefined;
  }

  if (cause instanceof Error) {
    return {
      name: cause.name,
      message: truncate(cause.message, maxLength),
    };
  }

  return truncate(safeStringify(cause), maxLength);
}

function safeStringify(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}
