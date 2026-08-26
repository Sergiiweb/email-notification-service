const DEFAULT_PORT = 3000;
const DEFAULT_LOG_LEVEL = "info";
const LOG_LEVELS = new Set(["debug", "info", "warn", "error", "silent"]);

export type EnvironmentVariables = {
  DATABASE_URL: string;
  PORT: number;
  LOG_LEVEL: string;
  REDIS_HOST?: string;
  REDIS_PORT: number;
  BULLMQ_PREFIX: string;
  NODE_ENV?: string;
};

export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const databaseUrl = readRequiredString(config, "DATABASE_URL");
  const port = readPort(config.PORT);
  const logLevel = readLogLevel(config.LOG_LEVEL);
  const redisHost = readOptionalString(config.REDIS_HOST);
  const redisPort = readPort(config.REDIS_PORT, 6379, "REDIS_PORT");
  const bullmqPrefix = readOptionalString(config.BULLMQ_PREFIX) ?? "bull";
  const nodeEnv = readOptionalString(config.NODE_ENV);

  return {
    ...config,
    DATABASE_URL: databaseUrl,
    PORT: port,
    LOG_LEVEL: logLevel,
    REDIS_HOST: redisHost,
    REDIS_PORT: redisPort,
    BULLMQ_PREFIX: bullmqPrefix,
    NODE_ENV: nodeEnv,
  };
}

function readRequiredString(
  config: Record<string, unknown>,
  key: string,
): string {
  const value = config[key];

  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${key} is required.`);
  }

  return value.trim();
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : undefined;
}

function readPort(
  value: unknown,
  defaultPort = DEFAULT_PORT,
  key = "PORT",
): number {
  if (value === undefined || value === null || value === "") {
    return defaultPort;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${key} must be an integer between 1 and 65535.`);
  }

  return port;
}

function readLogLevel(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_LOG_LEVEL;
  }

  if (typeof value !== "string" || !LOG_LEVELS.has(value)) {
    throw new Error(
      `LOG_LEVEL must be one of: ${Array.from(LOG_LEVELS).join(", ")}.`,
    );
  }

  return value;
}
