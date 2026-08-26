import { registerAs } from "@nestjs/config";

export const loggingConfig = registerAs("logging", () => ({
  level: process.env.LOG_LEVEL ?? "info",
  isProduction: process.env.NODE_ENV === "production",
  isTest: process.env.NODE_ENV === "test",
}));
