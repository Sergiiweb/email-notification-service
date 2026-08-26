import type { PinoLogger } from "nestjs-pino";

import { toLogError } from "./to-log-error";

type LogFields = Record<string, unknown>;
type LogInput = {
  fields?: LogFields;
  error?: unknown;
};

export function logDebug(
  logger: PinoLogger,
  message: string,
  input?: LogInput,
): void {
  logger.debug(toLogPayload(input), message);
}

export function logInfo(
  logger: PinoLogger,
  message: string,
  input?: LogInput,
): void {
  logger.info(toLogPayload(input), message);
}

export function logWarn(
  logger: PinoLogger,
  message: string,
  input?: LogInput,
): void {
  logger.warn(toLogPayload(input), message);
}

export function logError(
  logger: PinoLogger,
  message: string,
  input?: LogInput,
): void {
  logger.error(toLogPayload(input), message);
}

function toLogPayload(input?: LogInput): LogFields {
  return {
    ...input?.fields,
    ...(input?.error === undefined ? {} : { error: toLogError(input.error) }),
  };
}
