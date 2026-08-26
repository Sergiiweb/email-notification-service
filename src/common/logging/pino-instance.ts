import { createRequire } from "node:module";
import type { Params } from "nestjs-pino";

const nodeRequire = createRequire(__filename);
const IGNORED_AUTO_LOG_PATHS = new Set(["/favicon.ico", "/service-worker.js"]);

export type PinoLoggerConfig = {
  level: string;
  isProduction: boolean;
  isTest: boolean;
};

export function createPinoLoggerOptions(config: PinoLoggerConfig): Params {
  return {
    pinoHttp: {
      level: config.isTest ? "silent" : config.level,
      redact: ["req.headers.authorization", "req.headers.cookie"],
      autoLogging: {
        ignore: (req) => IGNORED_AUTO_LOG_PATHS.has(req.url ?? ""),
      },
      serializers: {
        req: serializeRequest,
        res: serializeResponse,
        err: serializeError,
      },
      transport:
        config.isProduction || config.isTest
          ? undefined
          : {
              target: nodeRequire.resolve("pino-pretty"),
              options: {
                colorize: true,
                singleLine: true,
                translateTime: "HH:MM:ss",
                ignore: "pid,hostname",
              },
            },
    },
  };
}

function serializeRequest(req: unknown) {
  const request = req as {
    id?: string | number;
    method?: string;
    url?: string;
  };

  return {
    id: request.id,
    method: request.method,
    url: request.url,
  };
}

function serializeResponse(res: unknown) {
  const response = res as {
    statusCode?: number;
  };

  return {
    statusCode: response.statusCode,
  };
}

function serializeError(error: unknown) {
  const err = error as {
    type?: string;
    name?: string;
    message?: string;
  };

  return {
    type: err.type ?? err.name,
    message: err.message,
  };
}
